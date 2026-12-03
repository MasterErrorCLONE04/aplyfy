import asyncio
import json
import re
from typing import Any
from urllib.parse import unquote, urlparse

from bs4 import BeautifulSoup
import httpx

from backend.config import get_settings

settings = get_settings()

MARKETPLACE_PATTERNS = {
    "aliexpress": [r"aliexpress\."],
    "temu": [r"temu\."],
    "shein": [r"shein\."],
    "mercadolibre": [r"mercadolibre\.", r"mercadolivre\."],
}

CURATED_FALLBACK_IMAGES = {
    "gaming": [
        "https://images.unsplash.com/photo-1606144042614-b2417e99c4e3?auto=format&fit=crop&w=1000&q=80",
        "https://images.unsplash.com/photo-1612287230202-1ff1d85d1bdf?auto=format&fit=crop&w=1000&q=80",
        "https://images.unsplash.com/photo-1592840496694-26d035b52b48?auto=format&fit=crop&w=1000&q=80",
    ],
    "tech": [
        "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=1000&q=80",
        "https://images.unsplash.com/photo-1546868871-7041f2a55e12?auto=format&fit=crop&w=1000&q=80",
        "https://images.unsplash.com/photo-1583394838336-acd977736f90?auto=format&fit=crop&w=1000&q=80",
    ],
    "home": [
        "https://images.unsplash.com/photo-1556911220-bff31c812dba?auto=format&fit=crop&w=1000&q=80",
        "https://images.unsplash.com/photo-1586023492125-27b2c045efd7?auto=format&fit=crop&w=1000&q=80",
        "https://images.unsplash.com/photo-1513694203232-719a280e022f?auto=format&fit=crop&w=1000&q=80",
    ],
    "fashion": [
        "https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=1000&q=80",
        "https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=1000&q=80",
        "https://images.unsplash.com/photo-1560343090-f0409e92791a?auto=format&fit=crop&w=1000&q=80",
    ],
}

GENERIC_SHELL_TITLES = {
    "mercado libre",
    "mercadolibre",
    "mercado livre",
    "aliexpress",
    "temu",
    "shein",
    "compre online",
    "envios gratis en el dia",
}


def detect_marketplace(url: str) -> str:
    lowered = url.lower()
    for name, patterns in MARKETPLACE_PATTERNS.items():
        if any(re.search(pat, lowered) for pat in patterns):
            return name
    return "generic"


def _normalize_ae_image_url(raw_url: str) -> str:
    url = raw_url.strip()
    if url.startswith("//"):
        url = f"https:{url}"
    # Strip thumbnail resizing suffixes like _80x80.jpg, _220x220q75.jpg_.webp, .jpg_640x640Q90.jpg
    url = re.sub(r"(\.(?:jpg|jpeg|png|webp))_\d+x\d+.*$", r"\1", url, flags=re.IGNORECASE)
    url = re.sub(r"_\d+x\d+[^/]*(\.(?:jpg|jpeg|png|webp))$", r"\1", url, flags=re.IGNORECASE)
    return url


def _extract_aliexpress_product_id(url: str) -> str | None:
    patterns = [
        r"/item/(\d+)\.html",
        r"/i/(\d+)\.html",
        r"x_object_id(?:%3A|:)(\d+)",
        r"productId=(\d+)",
    ]
    for pat in patterns:
        m = re.search(pat, url)
        if m:
            return m.group(1)
    return None


async def _fetch_aliexpress_reviews_and_stats(
    product_id: str, referer_url: str
) -> dict[str, Any]:
    """
    Queries AliExpress's public evaluation endpoint across multiple pages and photo filter
    to retrieve real customer reviews, customer photos, SKU variants, and rating statistics.
    """
    headers = {
        "User-Agent": (
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
            "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36"
        ),
        "Accept-Language": "es-ES,es;q=0.9,en;q=0.8",
        "Referer": referer_url,
    }

    async def fetch_page(client: httpx.AsyncClient, page: int, rev_filter: str = "all") -> dict[str, Any]:
        api_url = (
            f"https://feedback.aliexpress.com/pc/searchEvaluation.do"
            f"?productId={product_id}&lang=es_ES&country=CO"
            f"&page={page}&pageSize=20&filter={rev_filter}&sort=complex_default"
        )
        try:
            resp = await client.get(api_url)
            if resp.status_code == 200:
                return resp.json().get("data") or {}
        except Exception:
            return {}
        return {}

    reviews: list[dict[str, Any]] = []
    seen_ids: set[str] = set()
    review_images: list[str] = []
    discovered_variants: list[str] = []
    avg_rating: float | None = None
    total_reviews: int = 0
    positive_rate: float | None = None

    async with httpx.AsyncClient(timeout=10.0, headers=headers, follow_redirects=True) as client:
        # Fetch photo reviews first + 3 pages of top reviews concurrently (up to ~80 raw entries)
        results = await asyncio.gather(
            fetch_page(client, 1, "image"),
            fetch_page(client, 1, "all"),
            fetch_page(client, 2, "all"),
            fetch_page(client, 3, "all"),
            return_exceptions=True,
        )

    for res in results:
        if not isinstance(res, dict) or not res:
            continue
        stat = res.get("productEvaluationStatistic")
        if isinstance(stat, dict) and avg_rating is None:
            try:
                avg_rating = float(stat.get("evarageStar") or 4.8)
                total_reviews = int(stat.get("totalNum") or res.get("totalNum") or 0)
                positive_rate = float(stat.get("positiveRate") or 0.0)
            except (TypeError, ValueError):
                pass
        elif not total_reviews and res.get("totalNum"):
            try:
                total_reviews = int(res["totalNum"])
            except (TypeError, ValueError):
                pass

        for ev in res.get("evaViewList") or []:
            if not isinstance(ev, dict):
                continue
            ev_id = str(ev.get("evaluationIdStr") or ev.get("evaluationId") or "")
            if ev_id and ev_id in seen_ids:
                continue

            comment_text = (
                ev.get("buyerTranslationFeedback")
                or ev.get("buyerFeedback")
                or ev.get("buyerAddFbContent")
                or ""
            ).strip()

            ev_imgs_raw = ev.get("images") or []
            ev_imgs = [
                _normalize_ae_image_url(str(img))
                for img in ev_imgs_raw
                if str(img).startswith(("http", "//"))
            ]
            for r_img in ev_imgs:
                if r_img not in review_images:
                    review_images.append(r_img)

            sku_info = str(ev.get("skuInfo") or "").strip()
            if sku_info:
                # Extract clean option value e.g. "Color: Negro Tamaño: M" -> "Negro / M"
                parts = [p.split(":")[-1].strip() for p in sku_info.split(" ") if ":" in p]
                clean_var = " / ".join([p for p in parts if p]) or sku_info[:60]
                if clean_var and clean_var not in discovered_variants:
                    discovered_variants.append(clean_var)

            # Keep reviews that either have written text or customer photos
            if not comment_text and not ev_imgs:
                continue
            if not comment_text and ev_imgs:
                comment_text = "Compra verificada con fotografía real del producto recibido."

            if ev_id:
                seen_ids.add(ev_id)

            try:
                eval_score = float(ev.get("buyerEval") or 100)
                stars = round(max(1.0, min(5.0, eval_score / 20.0)), 1)
            except (TypeError, ValueError):
                stars = 5.0

            buyer_name = str(ev.get("buyerName") or "Comprador verificado").strip()
            country = str(ev.get("buyerCountry") or "").strip()
            author_display = f"{buyer_name} ({country})" if country else buyer_name

            reviews.append(
                {
                    "author_name": author_display[:115],
                    "rating": stars,
                    "comment": comment_text,
                    "country": country,
                    "sku_info": sku_info,
                    "eval_date": str(ev.get("evalDate") or ""),
                    "images": ev_imgs,
                }
            )

    return {
        "reviews": reviews,
        "review_images": review_images,
        "discovered_variants": discovered_variants[:12],
        "rating": avg_rating,
        "review_count": total_reviews or len(reviews),
        "positive_rate": positive_rate,
    }


def _extract_aliexpress_html_assets(html: str) -> dict[str, Any]:
    """
    Extracts ALL gallery images, SKU images, description URLs, title, and specs
    from AliExpress CSR/SSR HTML payloads (DCData, imagePathList, runParams, alicdn/aliexpress-media).
    """
    images: list[str] = []
    specs: list[dict[str, str]] = []
    variants: list[str] = []
    desc_url: str | None = None

    def add_img(u: str) -> None:
        norm = _normalize_ae_image_url(u)
        if not norm.startswith("http"):
            return
        # Skip tiny UI sprites/icons/avatars
        lowered = norm.lower()
        if any(skip in lowered for skip in ["avatar", "icon", "sprite", "logo", "banner_bg"]):
            return
        if norm not in images:
            images.append(norm)

    # 1. window._d_c_.DCData (CSR main gallery)
    dc_match = re.search(r"window\._d_c_\.DCData\s*=\s*(\{.*?\});", html, re.DOTALL)
    if dc_match:
        try:
            dc_data = json.loads(dc_match.group(1))
            for img in dc_data.get("imagePathList") or []:
                add_img(str(img))
            for img in dc_data.get("summImagePathList") or []:
                add_img(str(img))
        except Exception:
            pass

    # 2. Direct imagePathList array anywhere in scripts
    for arr_match in re.finditer(r'"imagePathList"\s*:\s*(\[[^\]]+\])', html):
        try:
            arr = json.loads(arr_match.group(1))
            for img in arr:
                add_img(str(img))
        except Exception:
            pass

    # 3. All kf/ product & SKU images hosted on aliexpress-media.com or alicdn.com
    for raw_img in re.findall(
        r'https?://ae[-a-z0-9]*\.(?:aliexpress-media|alicdn)\.com/kf/[A-Za-z0-9_\-]+\.(?:jpg|jpeg|png|webp)',
        html,
    ):
        add_img(raw_img)

    # 4. Extract SKU property values if embedded
    for prop_val in re.findall(r'"propertyValueDisplayName"\s*:\s*"([^"]{1,50})"', html):
        if prop_val not in variants:
            variants.append(prop_val)

    # 5. Extract product attributes/specs if embedded
    attr_names = re.findall(r'"attrName"\s*:\s*"([^"]{1,60})"', html)
    attr_vals = re.findall(r'"attrValue"\s*:\s*"([^"]{1,120})"', html)
    for k, v in zip(attr_names[:12], attr_vals[:12]):
        specs.append({"label": k, "value": v})

    # 6. Check external description HTML URL (contains long-form product detail images)
    desc_m = re.search(r'"descriptionUrl"\s*:\s*"([^"]+)"', html)
    if desc_m:
        desc_url = desc_m.group(1).replace("\\u002F", "/").replace("\\/", "/")
        if desc_url.startswith("//"):
            desc_url = f"https:{desc_url}"

    return {
        "images": images,
        "variants": variants[:14],
        "specs": specs,
        "description_url": desc_url,
    }


def _infer_currency_and_default_price(url: str, title: str) -> tuple[str, float]:
    lowered_url = url.lower()
    lowered_title = title.lower()
    is_high_ticket = any(
        w in lowered_title
        for w in [
            "consola",
            "nintendo",
            "playstation",
            "ps5",
            "xbox",
            "iphone",
            "laptop",
            "notebook",
            "smart tv",
            "celular",
            "nevera",
            "refrigerador",
        ]
    )

    if "mercadolibre.com.co" in lowered_url:
        return "COP", 2190000.0 if is_high_ticket else 119900.0
    if "mercadolibre.com.mx" in lowered_url:
        return "MXN", 8490.0 if is_high_ticket else 599.0
    if "mercadolibre.com.ar" in lowered_url:
        return "ARS", 690000.0 if is_high_ticket else 45000.0
    if "mercadolibre.cl" in lowered_url:
        return "CLP", 449990.0 if is_high_ticket else 29990.0
    if "mercadolibre.com.pe" in lowered_url:
        return "PEN", 1899.0 if is_high_ticket else 119.0
    return "USD", 349.0 if is_high_ticket else 19.90


def _infer_title_from_url(url: str, marketplace: str) -> str:
    parsed = urlparse(url)
    path = unquote(parsed.path or "")
    segments = [seg for seg in path.split("/") if seg and not seg.isdigit()]
    candidates: list[str] = []
    for seg in segments:
        cleaned = re.sub(r"\.(html|htm|php)$", "", seg, flags=re.IGNORECASE)
        cleaned = re.sub(
            r"^(MCO|MLA|MLM|MLC|MPE|MLB|MLU|MLV)-?\d+-?", "", cleaned, flags=re.IGNORECASE
        )
        cleaned = re.sub(r"-g-\d+.*$", "", cleaned)
        cleaned = re.sub(r"-p-\d+.*$", "", cleaned)
        cleaned = re.sub(r"\b\d{7,}\b", "", cleaned)
        words = [
            w
            for w in re.split(r"[-_]+", cleaned)
            if len(w) > 0 and not (len(w) > 4 and w.isdigit())
        ]
        if len(words) >= 3:
            candidates.append(" ".join(words).title())
    if candidates:
        return max(candidates, key=len)
    return "Producto Destacado Edición Pro"


def _is_interstitial_or_shell_title(title: str) -> bool:
    norm = re.sub(r"[^a-záéíóúñ0-9\s]", "", title.lower()).strip()
    if not norm or norm in GENERIC_SHELL_TITLES:
        return True
    blocked_keywords = [
        "captcha",
        "access denied",
        "just a moment",
        "security check",
        "robot",
        "login",
        "iniciar sesion",
        "ingresa a tu cuenta",
        "hola para continuar",
        "verifica que eres",
        "atencion requerida",
    ]
    if any(k in norm for k in blocked_keywords):
        return True
    if len(norm.split()) <= 4 and any(
        mp in norm for mp in ["mercado libre", "mercadolibre", "aliexpress", "temu", "shein"]
    ):
        return True
    return False


def _clean_product_title(title: str) -> str:
    cleaned = re.sub(r"\s*[-|]\s*AliExpress\s*\d*$", "", title, flags=re.IGNORECASE)
    cleaned = re.sub(r"\s*[-|]\s*Mercado\s*Libre.*$", "", cleaned, flags=re.IGNORECASE)
    return cleaned.strip()


def _parse_html_metadata(html: str, url: str) -> dict[str, Any]:
    soup = BeautifulSoup(html, "lxml")
    title = ""
    description = ""
    price: float | None = None
    currency = ""
    rating: float | None = None
    review_count = 0
    brand = ""
    images: list[str] = []
    specs: list[dict[str, str]] = []

    # 1. JSON-LD Product structured data
    for script in soup.find_all("script", type="application/ld+json"):
        try:
            raw = script.string or script.get_text()
            if not raw:
                continue
            data = json.loads(raw)
            items = data if isinstance(data, list) else [data]
            for item in items:
                if not isinstance(item, dict):
                    continue
                item_type = str(item.get("@type", "")).lower()
                if "product" in item_type:
                    title = title or str(item.get("name", "")).strip()
                    description = description or str(item.get("description", "")).strip()
                    if isinstance(item.get("brand"), dict):
                        brand = brand or str(item["brand"].get("name", "")).strip()
                    elif isinstance(item.get("brand"), str):
                        brand = brand or item["brand"].strip()

                    img_field = item.get("image")
                    if isinstance(img_field, list):
                        images.extend([str(i) for i in img_field if str(i).startswith("http")])
                    elif isinstance(img_field, str) and img_field.startswith("http"):
                        images.append(img_field)

                    offers = item.get("offers")
                    offer_obj = offers[0] if isinstance(offers, list) and offers else offers
                    if isinstance(offer_obj, dict):
                        currency = str(offer_obj.get("priceCurrency") or currency)
                        raw_price = offer_obj.get("price") or offer_obj.get("lowPrice")
                        if raw_price is not None:
                            try:
                                price = float(str(raw_price).replace(",", "."))
                            except ValueError:
                                pass

                    agg = item.get("aggregateRating")
                    if isinstance(agg, dict):
                        try:
                            rating = float(agg.get("ratingValue", 4.8))
                            review_count = int(
                                float(agg.get("reviewCount") or agg.get("ratingCount") or 0)
                            )
                        except (ValueError, TypeError):
                            pass
        except Exception:
            continue

    # 2. OpenGraph & Meta tags fallback
    og_title = soup.find("meta", property="og:title") or soup.find("meta", attrs={"name": "title"})
    if not title and og_title and og_title.get("content"):
        title = str(og_title["content"]).strip()
    if not title and soup.title and soup.title.string:
        title = soup.title.string.strip()

    title = _clean_product_title(title)

    if _is_interstitial_or_shell_title(title):
        title = ""
        images = []
        description = ""

    og_desc = soup.find("meta", property="og:description") or soup.find(
        "meta", attrs={"name": "description"}
    )
    if title and not description and og_desc and og_desc.get("content"):
        description = str(og_desc["content"]).strip()

    if title:
        for img_meta in soup.find_all("meta", property="og:image"):
            content = img_meta.get("content")
            if (
                content
                and str(content).startswith("http")
                and "logo" not in str(content).lower()
                and content not in images
            ):
                images.append(str(content))

    price_meta = soup.find("meta", property="product:price:amount") or soup.find(
        "meta", property="og:price:amount"
    )
    if title and price is None and price_meta and price_meta.get("content"):
        try:
            price = float(re.sub(r"[^\d.]", "", str(price_meta["content"])))
        except ValueError:
            pass

    # Try extracting price from og:title e.g. "12,50€ | Title..." or "US $9.99 | ..."
    if title and price is None and og_title and og_title.get("content"):
        raw_og = str(og_title["content"])
        m_price = re.search(r"(?:US\s*\$|COP\s*\$?|\$|€)\s*([\d.,]+)", raw_og)
        if m_price:
            try:
                num_str = m_price.group(1).replace(",", ".")
                price = float(num_str)
            except ValueError:
                pass

    curr_meta = soup.find("meta", property="product:price:currency") or soup.find(
        "meta", property="og:price:currency"
    )
    if curr_meta and curr_meta.get("content"):
        currency = str(curr_meta["content"]).upper()[:6]

    return {
        "title": title,
        "description": description,
        "reference_price": price,
        "currency": currency,
        "rating": rating,
        "review_count": review_count,
        "brand": brand,
        "images": list(dict.fromkeys(images)),
        "specs": specs,
    }


async def _fetch_via_httpx(url: str) -> str | None:
    headers = {
        "User-Agent": (
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
            "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36"
        ),
        "Accept-Language": "es-CO,es-419;q=0.9,es;q=0.8,en;q=0.7",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    }
    try:
        async with httpx.AsyncClient(follow_redirects=True, timeout=10.0, headers=headers) as client:
            resp = await client.get(url)
            if resp.status_code < 400 and resp.text:
                return resp.text
    except Exception:
        return None
    return None


def _parse_localized_price(raw: str) -> float | None:
    """
    Parses prices like '24.99', '125.900', '125,900.50', '89.900,00', '18,50'.
    """
    if not raw:
        return None
    cleaned = re.sub(r"[^\d.,]", "", raw).strip(".,")
    if not cleaned:
        return None
    # Both dot and comma present
    if "." in cleaned and "," in cleaned:
        if cleaned.rfind(",") > cleaned.rfind("."):
            # 125.900,50 -> 125900.50
            cleaned = cleaned.replace(".", "").replace(",", ".")
        else:
            # 125,900.50 -> 125900.50
            cleaned = cleaned.replace(",", "")
    elif "," in cleaned:
        parts = cleaned.split(",")
        if len(parts[-1]) == 3 and len(parts[0]) >= 1:
            # 125,900 -> 125900
            cleaned = cleaned.replace(",", "")
        else:
            # 24,99 -> 24.99
            cleaned = cleaned.replace(",", ".")
    elif "." in cleaned:
        parts = cleaned.split(".")
        if len(parts[-1]) == 3 and len(parts[0]) >= 1 and len(parts) >= 2:
            # 89.900 or 1.250.000 -> thousands separator
            cleaned = cleaned.replace(".", "")
    try:
        val = float(cleaned)
        return val if val > 0 else None
    except ValueError:
        return None


def _extract_aliexpress_price_and_currency(html: str) -> tuple[float | None, str | None]:
    """
    Extracts real product price & currency from rendered AliExpress DOM or embedded JSON.
    """
    if not html:
        return None, None

    currency: str | None = None
    # 1. Check DOM rendered price elements first (most accurate for user's locale)
    try:
        soup = BeautifulSoup(html, "lxml")
        for sel in [
            '[class*="price--currentPriceText"]',
            '[class*="product-price-current"]',
            '[class*="product-price-value"]',
            '[class*="price--current"]',
            '[data-pl="product-price"]',
        ]:
            el = soup.select_one(sel)
            if not el:
                continue
            txt = el.get_text(" ", strip=True)
            if not txt:
                continue
            up = txt.upper()
            if "COP" in up:
                currency = "COP"
            elif "MX$" in up or "MXN" in up:
                currency = "MXN"
            elif "ARS" in up:
                currency = "ARS"
            elif "CLP" in up:
                currency = "CLP"
            elif "PEN" in up or "S/" in up:
                currency = "PEN"
            elif "EUR" in up or "€" in txt:
                currency = "EUR"
            elif "US" in up or "$" in txt:
                currency = "USD"
            val = _parse_localized_price(txt)
            if val is not None:
                return val, currency
    except Exception:
        pass

    # 2. Embedded AliExpress JSON payloads (runParams / priceComponent / skuAmount)
    curr_m = re.search(r'"(?:currencyCode|currency|c_tp)"\s*:\s*"([A-Z]{3})"', html)
    if curr_m:
        currency = curr_m.group(1)

    for pat in [
        r'"(?:actMinPrice|minPrice|salePrice|discountPrice)"\s*:\s*"?([0-9][0-9.,]{0,14})"?',
        r'"(?:formatedActivityPrice|formatedPrice)"\s*:\s*"([^"]{1,35})"',
        r'"(?:minAmount|skuAmount|activityAmount)"\s*:\s*\{[^}]{0,140}"value"\s*:\s*([0-9]+(?:\.[0-9]+)?)',
    ]:
        m = re.search(pat, html)
        if m:
            raw = m.group(1)
            if not currency:
                up = raw.upper()
                if "COP" in up:
                    currency = "COP"
                elif "MX" in up:
                    currency = "MXN"
                elif "US" in up:
                    currency = "USD"
            val = _parse_localized_price(raw)
            if val is not None:
                return val, currency

    return None, currency


async def _fetch_via_playwright(url: str) -> str | None:
    if not settings.ENABLE_PLAYWRIGHT_FALLBACK:
        return None
    try:
        from playwright.async_api import async_playwright

        async with async_playwright() as p:
            if settings.PLAYWRIGHT_WS_ENDPOINT:
                browser = await p.chromium.connect(settings.PLAYWRIGHT_WS_ENDPOINT, timeout=8000)
            else:
                browser = await p.chromium.launch(headless=True)
            try:
                context = await browser.new_context(
                    locale="es-CO",
                    user_agent=(
                        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36"
                    ),
                )
                page = await context.new_page()
                await page.goto(url, wait_until="domcontentloaded", timeout=18000)
                try:
                    await page.wait_for_selector(
                        '[class*="price--currentPriceText"], [class*="price--current"], [class*="product-price-value"], [itemprop="price"]',
                        timeout=4500,
                    )
                except Exception:
                    await page.wait_for_timeout(1500)
                content = await page.content()
                return content
            finally:
                await browser.close()
    except Exception:
        return None


def _select_palette(title: str) -> str:
    lower_t = title.lower()
    if any(
        w in lower_t
        for w in ["nintendo", "switch", "consola", "gamer", "playstation", "xbox", "juego", "control"]
    ):
        return "gaming"
    if any(
        w in lower_t
        for w in ["vestido", "ropa", "zapato", "bolso", "reloj", "correa", "gafas", "chaqueta", "tenis"]
    ):
        return "fashion"
    if any(
        w in lower_t
        for w in ["hogar", "cocina", "lampara", "organizador", "humidificador", "sofa", "cafetera", "nevera"]
    ):
        return "home"
    return "tech"


async def extract_product_from_url(
    url: str,
    manual_fallback: dict[str, Any] | None = None,
) -> dict[str, Any]:
    marketplace = detect_marketplace(url)

    if manual_fallback and manual_fallback.get("title"):
        inferred_curr, inferred_price = _infer_currency_and_default_price(
            url, manual_fallback["title"]
        )
        palette_key = _select_palette(manual_fallback["title"])
        return {
            "marketplace": marketplace,
            "extraction_method": "manual",
            "title": manual_fallback["title"],
            "description": manual_fallback.get("description") or "",
            "reference_price": manual_fallback.get("reference_price") or inferred_price,
            "sale_price": manual_fallback.get("sale_price"),
            "currency": manual_fallback.get("currency") or inferred_curr,
            "images": manual_fallback.get("image_urls") or CURATED_FALLBACK_IMAGES[palette_key],
            "variants": manual_fallback.get("variants") or ["Estándar"],
            "specs": manual_fallback.get("specs") or [],
            "reviews": [],
            "rating": 4.8,
            "review_count": 42,
            "brand": "Selección Verificada",
        }

    method = "html"
    parsed: dict[str, Any] = {}
    extracted_reviews: list[dict[str, Any]] = []
    positive_rate: float | None = None

    html = await _fetch_via_httpx(url)
    if html:
        parsed = _parse_html_metadata(html, url)

    if not parsed.get("title") or not parsed.get("reference_price"):
        pw_html = await _fetch_via_playwright(url)
        if pw_html:
            pw_parsed = _parse_html_metadata(pw_html, url)
            if not html:
                html = pw_html
            else:
                # Keep rendered DOM alongside initial HTML so AliExpress deep extractor sees both
                html = pw_html + "\n" + html
            if not parsed.get("title") and pw_parsed.get("title"):
                parsed["title"] = pw_parsed["title"]
                method = "playwright"
            if not parsed.get("description") and pw_parsed.get("description"):
                parsed["description"] = pw_parsed["description"]
            if not parsed.get("reference_price") and pw_parsed.get("reference_price"):
                parsed["reference_price"] = pw_parsed["reference_price"]
                if pw_parsed.get("currency"):
                    parsed["currency"] = pw_parsed["currency"]
            if pw_parsed.get("images"):
                parsed["images"] = list(dict.fromkeys([*(parsed.get("images") or []), *pw_parsed["images"]]))

    # Deep AliExpress extraction: ALL gallery/SKU/description/review images + ALL real reviews + real price
    if marketplace == "aliexpress":
        ae_product_id = _extract_aliexpress_product_id(url)
        ae_assets = _extract_aliexpress_html_assets(html or "")
        if not parsed.get("reference_price"):
            ae_price, ae_curr = _extract_aliexpress_price_and_currency(html or "")
            if ae_price:
                parsed["reference_price"] = ae_price
            if ae_curr:
                parsed["currency"] = ae_curr

        # Merge all gallery + SKU images preserving order & uniqueness
        merged_imgs: list[str] = []
        for img in [*ae_assets["images"], *(parsed.get("images") or [])]:
            norm = _normalize_ae_image_url(img)
            if norm not in merged_imgs:
                merged_imgs.append(norm)

        # If external description HTML URL exists, fetch detail images too
        if ae_assets.get("description_url"):
            desc_html = await _fetch_via_httpx(ae_assets["description_url"])
            if desc_html:
                for d_img in re.findall(
                    r'https?://ae[-a-z0-9]*\.(?:aliexpress-media|alicdn)\.com/kf/[A-Za-z0-9_\-]+\.(?:jpg|jpeg|png|webp)',
                    desc_html,
                ):
                    norm_d = _normalize_ae_image_url(d_img)
                    if norm_d not in merged_imgs:
                        merged_imgs.append(norm_d)

        if ae_product_id:
            rev_bundle = await _fetch_aliexpress_reviews_and_stats(ae_product_id, url)
            extracted_reviews = rev_bundle["reviews"]
            if rev_bundle["rating"] is not None:
                parsed["rating"] = rev_bundle["rating"]
            if rev_bundle["review_count"]:
                parsed["review_count"] = rev_bundle["review_count"]
            positive_rate = rev_bundle.get("positive_rate")

            # Customer review photos belong ONLY to the reviews block, never to the product gallery
            review_img_set = set(rev_bundle["review_images"])
            merged_imgs = [i for i in merged_imgs if i not in review_img_set]

            if not ae_assets["variants"] and rev_bundle["discovered_variants"]:
                ae_assets["variants"] = rev_bundle["discovered_variants"]

        if merged_imgs:
            parsed["images"] = merged_imgs[:40]
            method = "aliexpress_deep_extractor"
        if ae_assets["variants"]:
            parsed["variants"] = ae_assets["variants"]
        if ae_assets["specs"]:
            parsed["specs"] = ae_assets["specs"]

    if not parsed.get("title"):
        if method != "aliexpress_deep_extractor":
            method = "url_smart_inference"
        inferred_title = _infer_title_from_url(url, marketplace)
        inferred_curr, inferred_price = _infer_currency_and_default_price(url, inferred_title)
        palette_key = _select_palette(inferred_title)
        parsed = {
            "title": inferred_title,
            "description": parsed.get("description")
            or (
                f"{inferred_title}. Entrega coordinada, pago protegido y "
                "atención directa con la tienda."
            ),
            "reference_price": parsed.get("reference_price"),
            "currency": parsed.get("currency"),
            "rating": parsed.get("rating") or 4.9,
            "review_count": parsed.get("review_count") or 128,
            "brand": parsed.get("brand") or "Edición Oficial",
            "images": parsed.get("images") or CURATED_FALLBACK_IMAGES[palette_key],
            "variants": parsed.get("variants"),
            "specs": parsed.get("specs")
            or [
                {"label": "Producto", "value": inferred_title[:90]},
                {"label": "Estado", "value": "Nuevo en empaque sellado"},
                {"label": "Garantía de atención", "value": "Soporte directo por WhatsApp"},
            ],
        }

    palette_key = _select_palette(parsed["title"])
    images = parsed.get("images") or CURATED_FALLBACK_IMAGES[palette_key]
    real_price = parsed.get("reference_price")
    price_found = bool(real_price and float(real_price) > 0)

    return {
        "marketplace": marketplace,
        "extraction_method": method,
        "title": parsed["title"][:280],
        "description": parsed.get("description")
        or f"Descubre {parsed['title']} con atención personalizada.",
        "reference_price": round(float(real_price), 2) if price_found else None,
        "price_found": price_found,
        "currency": parsed.get("currency") if price_found else None,
        "images": images,
        "variants": parsed.get("variants") or ["Edición Estándar", "Edición Completa / Pack"],
        "specs": [
            sp
            for sp in (parsed.get("specs") or [])
            if not any(
                bad in f"{sp.get('label', '')} {sp.get('value', '')}".lower()
                for bad in ("aliexpress", "temu", "shein", "mercado libre", "mercadolibre", "origen catálogo")
            )
        ]
        or [
            {"label": "Garantía", "value": "Respaldo directo y envío protegido"},
            {"label": "Presentación", "value": "Empaque original sellado"},
            {"label": "Atención", "value": "Asesoría directa pre y post venta"},
        ],
        "reviews": extracted_reviews,
        "positive_rate": positive_rate,
        "rating": parsed.get("rating") or 4.9,
        "review_count": parsed.get("review_count") or len(extracted_reviews) or 85,
        "brand": parsed.get("brand") or "Selección Oficial",
    }
