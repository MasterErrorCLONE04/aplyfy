import secrets
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from backend.database import get_db
from backend.models import AnalyticsEvent, LandingPage, Order, Payment, Product, Store
from backend.schemas import (
    AnalyticsEventCreate,
    LandingPageDetailOut,
    OrderCreatePublic,
    OrderOut,
    PublicCheckoutResponse,
    PublicOrderTrackOut,
    StoreOut,
)
from backend.services.ai_pipeline import (
    build_archetype_highlights,
    classify_design_archetype,
    estimate_category_price,
)
from backend.services.color_palette import extract_palette_from_images
from backend.services.extractor import extract_product_from_url
from backend.services.mercadopago import (
    create_checkout_preference,
    extract_mp_public_status,
    get_effective_seller_access_token,
    get_store_mp_integration,
)
from backend.utils import build_whatsapp_url

router = APIRouter(prefix="/public", tags=["Storefront Público"])


async def resolve_public_page(
    store_slug: str,
    product_slug: str,
    db: AsyncSession,
    allow_draft_preview: bool = False,
) -> LandingPage:
    stmt = (
        select(LandingPage)
        .join(Store, LandingPage.store_id == Store.id)
        .where(Store.slug == store_slug, LandingPage.slug == product_slug)
        .options(
            selectinload(LandingPage.store),
            selectinload(LandingPage.sections),
            selectinload(LandingPage.product).selectinload(Product.assets),
            selectinload(LandingPage.product).selectinload(Product.reviews),
        )
    )
    if not allow_draft_preview:
        stmt = stmt.where(LandingPage.status == "published")

    res = await db.execute(stmt)
    page = res.scalar_one_or_none()
    if not page:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Esta página de producto no está disponible o aún no ha sido publicada.",
        )
    return page


@router.get("/tienda/{store_slug}")
async def get_public_store_catalog(
    store_slug: str,
    db: AsyncSession = Depends(get_db),
) -> dict:
    store_res = await db.execute(
        select(Store).where(Store.slug == store_slug, Store.is_active.is_(True))
    )
    store = store_res.scalar_one_or_none()
    if not store:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tienda no encontrada.")

    pages_res = await db.execute(
        select(LandingPage)
        .where(LandingPage.store_id == store.id, LandingPage.status == "published")
        .options(selectinload(LandingPage.product).selectinload(Product.assets))
        .order_by(LandingPage.published_at.desc())
    )
    pages = pages_res.scalars().all()

    integ = await get_store_mp_integration(db, store.id)
    mp_status = extract_mp_public_status(integ)
    store_out = StoreOut.model_validate(store)
    store_out.mp_connected = mp_status["mp_connected"]
    store_out.mp_user_id = mp_status["mp_user_id"]
    store_out.mp_connected_email = mp_status["mp_connected_email"]

    return {
        "store": store_out,
        "products": [
            {
                "id": p.id,
                "slug": p.slug,
                "title": p.title,
                "subtitle": p.subtitle,
                "sale_price": p.product.sale_price,
                "compare_at_price": p.product.compare_at_price,
                "currency": p.product.currency,
                "thumbnail_url": p.product.assets[0].url if p.product.assets else None,
            }
            for p in pages
        ],
    }


@router.get("/tienda/{store_slug}/{product_slug}", response_model=LandingPageDetailOut)
async def get_public_product_page(
    store_slug: str,
    product_slug: str,
    preview: bool = False,
    db: AsyncSession = Depends(get_db),
) -> LandingPageDetailOut:
    page = await resolve_public_page(
        store_slug=store_slug,
        product_slug=product_slug,
        db=db,
        allow_draft_preview=preview,
    )
    out = LandingPageDetailOut.model_validate(page)
    integ = await get_store_mp_integration(db, page.store_id)
    mp_status = extract_mp_public_status(integ)
    out.store.mp_connected = mp_status["mp_connected"]
    out.store.mp_user_id = mp_status["mp_user_id"]
    out.store.mp_connected_email = mp_status["mp_connected_email"]
    return out


@router.post("/tienda/{store_slug}/{product_slug}/events", status_code=status.HTTP_201_CREATED)
async def record_public_event(
    store_slug: str,
    product_slug: str,
    data: AnalyticsEventCreate,
    db: AsyncSession = Depends(get_db),
) -> dict:
    page = await resolve_public_page(
        store_slug=store_slug,
        product_slug=product_slug,
        db=db,
        allow_draft_preview=True,
    )
    db.add(
        AnalyticsEvent(
            store_id=page.store_id,
            landing_page_id=page.id,
            event_type=data.event_type,
            referrer=data.referrer,
        )
    )
    await db.commit()
    return {"ok": True}


@router.post(
    "/tienda/{store_slug}/{product_slug}/checkout",
    response_model=PublicCheckoutResponse,
    status_code=status.HTTP_201_CREATED,
)
async def create_public_checkout_order(
    store_slug: str,
    product_slug: str,
    data: OrderCreatePublic,
    preview: bool = False,
    db: AsyncSession = Depends(get_db),
) -> PublicCheckoutResponse:
    page = await resolve_public_page(
        store_slug=store_slug,
        product_slug=product_slug,
        db=db,
        allow_draft_preview=preview,
    )
    unit_price = float(page.product.sale_price)
    discount_pct = 0.0
    if data.apply_bundle_discount:
        bundles_cfg = (page.theme_config or {}).get("bundles") or [
            {"qty": 1, "discount_pct": 0},
            {"qty": 2, "discount_pct": 15},
            {"qty": 3, "discount_pct": 25},
        ]
        matching = [
            float(b.get("discount_pct", 0))
            for b in bundles_cfg
            if int(b.get("qty", 1)) <= data.quantity
        ]
        if matching:
            discount_pct = max(0.0, min(60.0, max(matching)))

    effective_unit = round(unit_price * (1.0 - discount_pct / 100.0), 2)
    total_amount = round(effective_unit * data.quantity, 2)
    currency = page.product.currency or page.store.currency or "USD"
    order_number = f"APL-{secrets.token_hex(3).upper()}"

    order = Order(
        order_number=order_number,
        store_id=page.store_id,
        landing_page_id=page.id,
        product_id=page.product_id,
        buyer_name=data.buyer_name.strip(),
        buyer_phone=data.buyer_phone.strip(),
        buyer_email=data.buyer_email,
        shipping_address=data.shipping_address,
        shipping_city=data.shipping_city,
        shipping_notes=data.shipping_notes,
        variant_selected=data.variant_selected,
        quantity=data.quantity,
        unit_price=unit_price,
        total_amount=total_amount,
        currency=currency,
        checkout_channel=data.checkout_channel,
        status="pending",
    )
    db.add(order)
    await db.flush()

    mp_link = page.mercadopago_payment_link or page.store.mercadopago_default_link
    provider = "whatsapp_manual"
    external_ref: str | None = None

    if data.checkout_channel == "mercadopago":
        provider = "mercadopago_link"
        seller_token, _ = await get_effective_seller_access_token(db, page.store_id)
        if seller_token:
            try:
                item_title = page.title
                if data.variant_selected:
                    item_title = f"{page.title} ({data.variant_selected})"
                pref = await create_checkout_preference(
                    access_token=seller_token,
                    title=item_title,
                    quantity=data.quantity,
                    unit_price=effective_unit,
                    currency=currency,
                    order_number=order_number,
                    buyer_name=order.buyer_name,
                    buyer_email=order.buyer_email,
                )
                if pref.get("init_point"):
                    mp_link = pref["init_point"]
                    provider = "mercadopago_checkout_pro"
                    external_ref = pref.get("preference_id")
            except Exception:
                # Fall back to static payment link if Checkout Pro call fails
                pass

    db.add(
        Payment(
            order_id=order.id,
            provider=provider,
            payment_link=mp_link,
            external_reference=external_ref,
            amount=total_amount,
            currency=currency,
            status="pending",
        )
    )

    db.add(
        AnalyticsEvent(
            store_id=page.store_id,
            landing_page_id=page.id,
            event_type="order_created",
        )
    )

    await db.commit()
    await db.refresh(order)

    wa_phone = page.whatsapp_override or page.store.whatsapp_number or ""
    variant_line = f"\n• Variante: {data.variant_selected}" if data.variant_selected else ""
    city_line = f"\n• Ciudad/Dirección: {data.shipping_city or ''} {data.shipping_address or ''}".strip()
    wa_message = (
        f"¡Hola {page.store.name}! Quiero confirmar mi pedido *{order.order_number}*:\n"
        f"• Producto: {page.title}"
        f"{variant_line}\n"
        f"• Cantidad: {data.quantity}\n"
        f"• Total: {total_amount:.2f} {currency}\n"
        f"• Comprador: {order.buyer_name} ({order.buyer_phone})\n"
        f"{city_line}"
    ).strip()

    whatsapp_url = build_whatsapp_url(wa_phone, wa_message)

    return PublicCheckoutResponse(
        order=OrderOut.model_validate(order),
        whatsapp_url=whatsapp_url,
        mercadopago_url=mp_link,
    )


@router.get("/orders/{order_number}", response_model=PublicOrderTrackOut)
async def track_public_order(
    order_number: str,
    db: AsyncSession = Depends(get_db),
) -> PublicOrderTrackOut:
    clean_num = order_number.strip().upper()
    res = await db.execute(
        select(Order)
        .where(Order.order_number == clean_num)
        .options(selectinload(Order.store))
    )
    order = res.scalar_one_or_none()
    if not order:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No encontramos un pedido con ese código.",
        )

    product_title = "Producto"
    product_slug: str | None = None
    product_image: str | None = None
    if order.product_id:
        p_res = await db.execute(
            select(Product)
            .where(Product.id == order.product_id)
            .options(selectinload(Product.assets))
        )
        prod = p_res.scalar_one_or_none()
        if prod:
            product_title = prod.title
            product_slug = prod.slug
            if prod.assets:
                product_image = prod.assets[0].url

    return PublicOrderTrackOut(
        order_number=order.order_number,
        status=order.status,
        store_name=order.store.name,
        store_slug=order.store.slug,
        store_whatsapp=order.store.whatsapp_number,
        product_title=product_title,
        product_slug=product_slug,
        product_image=product_image,
        variant_selected=order.variant_selected,
        quantity=order.quantity,
        total_amount=order.total_amount,
        currency=order.currency,
        checkout_channel=order.checkout_channel,
        payment_reference=order.payment_reference,
        created_at=order.created_at,
        updated_at=order.updated_at,
    )


class PublicPreviewExtractRequest(BaseModel):
    url: str = Field(..., min_length=8, max_length=2000)
    currency: str = Field(default="COP", max_length=8)


@router.post("/preview-extract")
async def public_preview_extract(payload: PublicPreviewExtractRequest) -> dict:
    url = payload.url.strip()
    if not (url.startswith("http://") or url.startswith("https://")):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Ingresa una URL válida que empiece con http:// o https://",
        )

    extracted = await extract_product_from_url(url)
    images = (extracted.get("images") or [])[:6]
    palette = await extract_palette_from_images(images[:2])

    requested_curr = (payload.currency or "COP").upper()
    if extracted.get("price_found") and extracted.get("reference_price"):
        curr = (extracted.get("currency") or requested_curr).upper()
        sale_price = round(float(extracted["reference_price"]) * 1.45, 2)
    else:
        curr = requested_curr
        sale_price = estimate_category_price(extracted.get("title") or "Producto", curr)

    compare_at_price = round(sale_price * 1.25, 0 if curr in {"COP", "CLP", "ARS"} else 2)
    title_val = extracted.get("title") or "Producto seleccionado"
    desc_val = (extracted.get("description") or "")[:240]
    specs_val = (extracted.get("specs") or [])[:8]
    arch_info = classify_design_archetype(
        title=title_val,
        description=desc_val,
        sale_price=sale_price,
        currency=curr,
    )
    spec_highlights, bento_features = build_archetype_highlights(
        title=title_val,
        specs=specs_val,
        benefits=[],
        archetype=arch_info["design_archetype"],
    )

    return {
        "title": title_val,
        "description": desc_val,
        "images": images,
        "variants": (extracted.get("variants") or ["Estándar"])[:4],
        "specs": specs_val,
        "reviews": (extracted.get("reviews") or [])[:6],
        "rating": extracted.get("rating") or 4.9,
        "review_count": extracted.get("review_count") or 85,
        "sale_price": sale_price,
        "compare_at_price": compare_at_price,
        "currency": curr,
        "palette": palette,
        "design_archetype": arch_info["design_archetype"],
        "bundles_enabled": arch_info["bundles_enabled"],
        "spec_highlights": spec_highlights,
        "bento_features": bento_features,
    }
