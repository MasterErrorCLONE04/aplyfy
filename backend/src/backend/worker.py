import asyncio
from datetime import datetime, timezone
from typing import Any

from celery import Celery
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.pool import NullPool

from backend.config import get_settings
from backend.database import AsyncSessionLocal
from backend.models import (
    AgentJob,
    Asset,
    LandingPage,
    PageSection,
    Product,
    ProductReview,
    ProductSource,
    Store,
)
from backend.services.ai_pipeline import estimate_category_price, run_six_agent_pipeline
from backend.services.color_palette import extract_palette_from_images
from backend.services.extractor import extract_product_from_url
from backend.utils import slugify

settings = get_settings()

celery_app = Celery(
    "aplyfy_worker",
    broker=settings.REDIS_URL,
    backend=settings.REDIS_URL,
)
celery_app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="UTC",
    enable_utc=True,
)


def _make_worker_session_factory() -> tuple[Any, async_sessionmaker[AsyncSession]]:
    """
    Creates an isolated NullPool async engine per Celery asyncio.run() invocation
    so asyncpg connections are never shared across closed event loops.
    """
    if settings.DATABASE_URL.startswith("sqlite"):
        return None, AsyncSessionLocal

    worker_engine = create_async_engine(
        settings.DATABASE_URL,
        poolclass=NullPool,
        echo=False,
        future=True,
    )
    factory = async_sessionmaker(
        bind=worker_engine,
        class_=AsyncSession,
        expire_on_commit=False,
        autoflush=False,
    )
    return worker_engine, factory


async def execute_import_job(
    job_id: str,
    tone: str = "persuasivo_moderno",
    target_sale_price: float | None = None,
    manual_fallback: dict[str, Any] | None = None,
    layout_variant: str = "auto",
    margin_percent: float = 45.0,
    use_isolated_engine: bool = False,
) -> None:
    worker_engine, session_factory = (
        _make_worker_session_factory() if use_isolated_engine else (None, AsyncSessionLocal)
    )
    try:
        async with session_factory() as db:
            result = await db.execute(select(AgentJob).where(AgentJob.id == job_id))
            job = result.scalar_one_or_none()
            if not job:
                return

            store_res = await db.execute(select(Store).where(Store.id == job.store_id))
            store = store_res.scalar_one_or_none()
            if not store:
                job.status = "failed"
                job.error_message = "Tienda asociada no encontrada."
                await db.commit()
                return

            try:
                job.status = "running"
                job.current_agent = "extractor"
                job.progress = 8
                await db.commit()

                extracted = await extract_product_from_url(
                    job.source_url, manual_fallback=manual_fallback
                )
                job.marketplace = extracted["marketplace"]

                async def update_progress(
                    agent_id: str, progress: int, steps_log: list[dict[str, Any]]
                ) -> None:
                    job.current_agent = agent_id
                    job.progress = progress
                    job.steps_log = list(steps_log)
                    await db.commit()

                generated = await run_six_agent_pipeline(
                    extracted=extracted,
                    tone=tone,
                    target_sale_price=target_sale_price,
                    layout_variant=layout_variant,
                    margin_percent=margin_percent,
                    store_currency=store.currency or "USD",
                    on_step_progress=update_progress,
                )

                base_slug = slugify(generated["commercial_title"])
                slug_candidate = base_slug
                counter = 1
                while (
                    await db.execute(
                        select(LandingPage).where(
                            LandingPage.store_id == store.id,
                            LandingPage.slug == slug_candidate,
                        )
                    )
                ).scalar_one_or_none():
                    counter += 1
                    slug_candidate = f"{base_slug}-{counter}"

                currency = generated.get("currency") or store.currency or "USD"
                product = Product(
                    store_id=store.id,
                    title=generated["commercial_title"],
                    slug=slug_candidate,
                    reference_price=extracted.get("reference_price"),
                    sale_price=generated["sale_price"],
                    compare_at_price=generated["compare_at_price"],
                    currency=currency,
                    category=generated["category"],
                    brand=extracted.get("brand"),
                    variants_json=extracted.get("variants") or ["Estándar"],
                    specs_json=extracted.get("specs") or [],
                    raw_description=extracted.get("description"),
                    rating=extracted.get("rating") or 4.8,
                    review_count=extracted.get("review_count") or 0,
                    shipping_info="Envío coordinado a todo el país tras confirmar tu pedido",
                )
                db.add(product)
                await db.flush()

                db.add(
                    ProductSource(
                        product_id=product.id,
                        source_url=job.source_url,
                        marketplace=extracted["marketplace"],
                        extraction_method=extracted["extraction_method"],
                        extracted_payload=extracted,
                    )
                )

                for idx, img_url in enumerate(extracted.get("images") or []):
                    db.add(
                        Asset(
                            store_id=store.id,
                            product_id=product.id,
                            asset_type="image",
                            url=img_url,
                            alt_text=f"{product.title} - vista {idx + 1}",
                            is_authorized=True,
                            position=idx,
                        )
                    )

                rev_source_type = (
                    "aliexpress_review" if generated.get("has_real_reviews") else "ai_summary"
                )
                for rev in generated["ai_reviews"]:
                    db.add(
                        ProductReview(
                            product_id=product.id,
                            author_name=rev["author_name"],
                            rating=float(rev.get("rating", 4.8)),
                            comment=rev["comment"],
                            source_type=rev_source_type,
                            is_permitted=True,
                        )
                    )

                landing_page = LandingPage(
                    store_id=store.id,
                    product_id=product.id,
                    slug=slug_candidate,
                    title=generated["commercial_title"],
                    subtitle=generated["subtitle"],
                    meta_title=f"{generated['commercial_title']} | {store.name}"[:195],
                    meta_description=(generated["subtitle"] or "")[:310],
                    status="draft",
                    theme_config=generated["theme_config"],
                    whatsapp_override=store.whatsapp_number,
                    mercadopago_payment_link=store.mercadopago_default_link,
                )
                db.add(landing_page)
                await db.flush()

                for sec in generated["sections"]:
                    db.add(
                        PageSection(
                            landing_page_id=landing_page.id,
                            section_type=sec["section_type"],
                            position=sec["position"],
                            is_visible=sec["is_visible"],
                            content=sec["content"],
                        )
                    )

                job.product_id = product.id
                job.landing_page_id = landing_page.id
                job.status = "completed"
                job.progress = 100
                job.current_agent = "validator"
                job.steps_log = generated["steps_log"]
                job.completed_at = datetime.now(timezone.utc)
                await db.commit()

            except Exception as exc:
                await db.rollback()
                job.status = "failed"
                job.error_message = str(exc)
                await db.commit()
    finally:
        if worker_engine is not None:
            await worker_engine.dispose()


@celery_app.task(name="aplyfy.process_import_job")
def process_import_job_task(
    job_id: str,
    tone: str = "persuasivo_moderno",
    target_sale_price: float | None = None,
    manual_fallback: dict[str, Any] | None = None,
    layout_variant: str = "auto",
    margin_percent: float = 45.0,
) -> None:
    asyncio.run(
        execute_import_job(
            job_id=job_id,
            tone=tone,
            target_sale_price=target_sale_price,
            manual_fallback=manual_fallback,
            layout_variant=layout_variant,
            margin_percent=margin_percent,
            use_isolated_engine=True,
        )
    )


async def dispatch_import_job(
    job_id: str,
    tone: str = "persuasivo_moderno",
    target_sale_price: float | None = None,
    manual_fallback: dict[str, Any] | None = None,
    layout_variant: str = "auto",
    margin_percent: float = 45.0,
) -> None:
    if settings.USE_CELERY_WORKER:
        try:
            process_import_job_task.delay(
                job_id, tone, target_sale_price, manual_fallback, layout_variant, margin_percent
            )
            return
        except Exception:
            pass
    asyncio.create_task(
        execute_import_job(
            job_id=job_id,
            tone=tone,
            target_sale_price=target_sale_price,
            manual_fallback=manual_fallback,
            layout_variant=layout_variant,
            margin_percent=margin_percent,
            use_isolated_engine=False,
        )
    )


async def execute_collection_import_job(
    job_id: str,
    source_urls: list[str],
    collection_title: str | None = None,
    tone: str = "premium_minimalista",
    layout_variant: str = "auto",
    margin_percent: float = 45.0,
    use_isolated_engine: bool = False,
) -> None:
    """
    Imports multiple marketplace URLs into ONE single multi-product storefront/landing page.
    """
    worker_engine, session_factory = (
        _make_worker_session_factory() if use_isolated_engine else (None, AsyncSessionLocal)
    )
    try:
        async with session_factory() as db:
            result = await db.execute(select(AgentJob).where(AgentJob.id == job_id))
            job = result.scalar_one_or_none()
            if not job:
                return

            store_res = await db.execute(select(Store).where(Store.id == job.store_id))
            store = store_res.scalar_one_or_none()
            if not store:
                job.status = "failed"
                job.error_message = "Tienda asociada no encontrada."
                await db.commit()
                return

            steps_log: list[dict[str, Any]] = []

            async def record_step(agent_id: str, label: str, summary: str, progress: int) -> None:
                steps_log.append(
                    {
                        "agent": agent_id,
                        "label": label,
                        "summary": summary,
                        "status": "completed",
                    }
                )
                job.current_agent = agent_id
                job.progress = progress
                job.steps_log = list(steps_log)
                await db.commit()

            try:
                job.status = "running"
                job.current_agent = "extractor"
                job.progress = 8
                await db.commit()

                # 1. Extract all URLs with controlled concurrency
                sem = asyncio.Semaphore(3)

                async def _extract_one(url: str) -> dict[str, Any] | None:
                    async with sem:
                        try:
                            return await extract_product_from_url(url)
                        except Exception:
                            return None

                extracted_list_raw = await asyncio.gather(*[_extract_one(u) for u in source_urls])
                extracted_list = [e for e in extracted_list_raw if e]
                if not extracted_list:
                    raise RuntimeError("No se pudo extraer información de los enlaces proporcionados.")

                await record_step(
                    "extractor",
                    "Extractor",
                    f"{len(extracted_list)} de {len(source_urls)} productos extraídos con fotos y reseñas",
                    32,
                )

                # 2. Normalize catalog items & compute prices with margin
                margin_mult = 1.0 + max(0.0, float(margin_percent)) / 100.0
                catalog_items: list[dict[str, Any]] = []
                cover_images: list[str] = []
                combined_reviews: list[dict[str, Any]] = []
                currency = store.currency or "USD"

                for idx, ext in enumerate(extracted_list):
                    item_currency = ext.get("currency") or store.currency or currency
                    if idx == 0 and item_currency:
                        currency = item_currency
                    clean_title = (ext.get("title") or f"Producto {idx + 1}").strip()
                    if len(clean_title) > 95:
                        clean_title = clean_title[:92].rsplit(" ", 1)[0] + "..."
                    if ext.get("price_found") and ext.get("reference_price"):
                        sale_price = round(float(ext["reference_price"]) * margin_mult, 2)
                    else:
                        sale_price = estimate_category_price(clean_title, item_currency)
                    compare_price = round(sale_price * 1.28, 2)
                    imgs = list(ext.get("images") or [])
                    if imgs:
                        cover_images.append(imgs[0])

                    item_reviews = list(ext.get("reviews") or [])[:6]
                    for rev in item_reviews[:3]:
                        combined_reviews.append(
                            {
                                "author_name": rev.get("author_name") or "Comprador verificado",
                                "rating": float(rev.get("rating") or 5.0),
                                "comment": rev.get("comment") or "",
                                "sku_info": rev.get("sku_info") or ext.get("title", "")[:48],
                                "eval_date": rev.get("eval_date") or "",
                                "images": list(rev.get("images") or [])[:4],
                            }
                        )

                    clean_title = (ext.get("title") or f"Producto {idx + 1}").strip()
                    if len(clean_title) > 95:
                        clean_title = clean_title[:92].rsplit(" ", 1)[0] + "..."

                    catalog_items.append(
                        {
                            "id": f"item-{idx + 1}",
                            "title": clean_title,
                            "subtitle": (ext.get("description") or "")[:140].strip(),
                            "price": sale_price,
                            "compare_at_price": compare_price,
                            "currency": item_currency,
                            "images": imgs[:12],
                            "variants": list(ext.get("variants") or ["Edición Estándar"])[:16],
                            "rating": float(ext.get("rating") or 4.8),
                            "review_count": int(ext.get("review_count") or 0),
                            "shipping_info": "Envío coordinado a todo el país",
                            "source_url": ext.get("source_url") or source_urls[idx],
                            "specs": list(ext.get("specs") or [])[:10],
                            "reviews": item_reviews,
                        }
                    )

                await record_step(
                    "analyst",
                    "Analista",
                    f"Catálogo estructurado con {len(catalog_items)} productos y margen +{int(margin_percent)}%",
                    52,
                )

                # 3. Extract unified palette from collection product covers
                palette = await extract_palette_from_images(cover_images[:4])
                resolved_layout = (
                    layout_variant
                    if layout_variant in ("editorial", "boutique", "showcase")
                    else "boutique"
                )
                theme_config: dict[str, Any] = {
                    **palette,
                    "layout_variant": resolved_layout,
                    "page_mode": "collection",
                    "collection_count": len(catalog_items),
                    "bundles_enabled": False,
                }

                await record_step(
                    "designer",
                    "Diseñador",
                    f"Paleta extraída ({palette['primary']}) · plantilla {resolved_layout}",
                    72,
                )

                # 4. Build collection title, copy & sections
                final_title = (collection_title or "").strip() or (
                    f"Colección {store.name} · {len(catalog_items)} seleccionados"
                )
                min_price = min(it["price"] for it in catalog_items)
                max_compare = max(it["compare_at_price"] for it in catalog_items)
                avg_rating = round(
                    sum(it["rating"] for it in catalog_items) / max(1, len(catalog_items)), 1
                )
                total_reviews = sum(it["review_count"] for it in catalog_items)

                subtitle = (
                    f"Explora nuestra selección curada de {len(catalog_items)} productos en un solo lugar, "
                    "elige tus favoritos y confirma tu pedido directamente."
                )

                sections = [
                    {
                        "section_type": "hero",
                        "position": 0,
                        "is_visible": True,
                        "content": {
                            "badge": f"Colección seleccionada · {len(catalog_items)} productos",
                            "headline": final_title,
                            "subheadline": subtitle,
                            "highlight_bullets": [
                                f"{len(catalog_items)} productos disponibles en una sola tienda",
                                "Puedes combinar varios productos en un mismo pedido",
                                "Atención directa por WhatsApp y pago seguro",
                                "Envío coordinado con seguimiento personalizado",
                            ],
                            "cta_primary_text": "Explorar productos",
                            "cta_secondary_text": "Pagar con Mercado Pago",
                        },
                    },
                    {
                        "section_type": "catalog",
                        "position": 1,
                        "is_visible": True,
                        "content": {
                            "title": "Catálogo de la colección",
                            "subtitle": "Haz clic en cualquier producto para ver todas sus fotos y variantes, o agrégalo directo a tu pedido.",
                            "items": catalog_items,
                        },
                    },
                    {
                        "section_type": "benefits",
                        "position": 2,
                        "is_visible": True,
                        "content": {
                            "title": f"Por qué comprar en {store.name}",
                            "subtitle": "Todo reunido en una sola experiencia clara y rápida.",
                            "items": [
                                {
                                    "title": "Selección curada en un solo lugar",
                                    "description": "Compara modelos, fotos reales y presentaciones sin salir de la página.",
                                },
                                {
                                    "title": "Combina productos en un solo envío",
                                    "description": "Agrega uno o varios artículos al carrito y coordina todo en un único pedido.",
                                },
                                {
                                    "title": "Acompañamiento directo",
                                    "description": "Resuelve dudas al instante por WhatsApp antes y después de tu compra.",
                                },
                                {
                                    "title": "Pago flexible y protegido",
                                    "description": "Confirma tu orden por WhatsApp o mediante link oficial de Mercado Pago.",
                                },
                            ],
                        },
                    },
                    {
                        "section_type": "reviews",
                        "position": 3,
                        "is_visible": len(combined_reviews) > 0,
                        "content": {
                            "title": "Opiniones de compradores de la colección",
                            "average_rating": avg_rating,
                            "total_reviews": total_reviews or len(combined_reviews),
                            "items": combined_reviews[:18],
                        },
                    },
                    {
                        "section_type": "faq",
                        "position": 4,
                        "is_visible": True,
                        "content": {
                            "title": "Preguntas frecuentes",
                            "items": [
                                {
                                    "question": "¿Puedo pedir varios productos de esta página en una sola orden?",
                                    "answer": "Sí. Agrega todos los productos y variantes que desees al carrito y al finalizar enviaremos el resumen completo de tu pedido.",
                                },
                                {
                                    "question": "¿Cómo coordino el pago y el envío?",
                                    "answer": "Al confirmar tu pedido puedes finalizar directo por WhatsApp con nuestro equipo o usando el link de Mercado Pago.",
                                },
                                {
                                    "question": "¿Las fotos corresponden a los productos reales?",
                                    "answer": "Sí, cada tarjeta te permite abrir el visor con todas las fotografías y variantes disponibles.",
                                },
                            ],
                        },
                    },
                    {
                        "section_type": "cta_pricing",
                        "position": 5,
                        "is_visible": True,
                        "content": {
                            "title": "Arma tu pedido en menos de un minuto",
                            "subtitle": f"Explora los {len(catalog_items)} productos de {final_title} y confirma por WhatsApp o Mercado Pago.",
                        },
                    },
                ]

                await record_step(
                    "copywriter",
                    "Copywriter",
                    "Estructura comercial de tienda multi-producto generada",
                    88,
                )

                # 5. Persist as ONE LandingPage + ONE anchor Product
                base_slug = slugify(final_title)
                slug_candidate = base_slug
                counter = 1
                while (
                    await db.execute(
                        select(LandingPage).where(
                            LandingPage.store_id == store.id,
                            LandingPage.slug == slug_candidate,
                        )
                    )
                ).scalar_one_or_none():
                    counter += 1
                    slug_candidate = f"{base_slug}-{counter}"

                product = Product(
                    store_id=store.id,
                    title=final_title,
                    slug=slug_candidate,
                    reference_price=round(min_price / margin_mult, 2),
                    sale_price=min_price,
                    compare_at_price=max_compare,
                    currency=currency,
                    category="Colección multi-producto",
                    brand=store.name,
                    variants_json=[it["title"][:60] for it in catalog_items],
                    specs_json=[
                        {"label": "Productos incluidos", "value": str(len(catalog_items))},
                        {"label": "Pedido combinado", "value": "Disponible en un solo envío"},
                    ],
                    raw_description=subtitle,
                    rating=avg_rating,
                    review_count=total_reviews,
                    shipping_info="Envío coordinado a todo el país tras confirmar tu pedido",
                )
                db.add(product)
                await db.flush()

                for idx, img_url in enumerate(cover_images[:12]):
                    db.add(
                        Asset(
                            store_id=store.id,
                            product_id=product.id,
                            asset_type="image",
                            url=img_url,
                            alt_text=f"{final_title} - producto {idx + 1}",
                            is_authorized=True,
                            position=idx,
                        )
                    )

                landing_page = LandingPage(
                    store_id=store.id,
                    product_id=product.id,
                    slug=slug_candidate,
                    title=final_title,
                    subtitle=subtitle,
                    meta_title=f"{final_title} | {store.name}"[:195],
                    meta_description=subtitle[:310],
                    status="draft",
                    theme_config=theme_config,
                    whatsapp_override=store.whatsapp_number,
                    mercadopago_payment_link=store.mercadopago_default_link,
                )
                db.add(landing_page)
                await db.flush()

                for sec in sections:
                    db.add(
                        PageSection(
                            landing_page_id=landing_page.id,
                            section_type=sec["section_type"],
                            position=sec["position"],
                            is_visible=sec["is_visible"],
                            content=sec["content"],
                        )
                    )

                await record_step(
                    "validator",
                    "Validador",
                    f"Página única creada con {len(catalog_items)} productos listos para editar",
                    100,
                )

                job.product_id = product.id
                job.landing_page_id = landing_page.id
                job.status = "completed"
                job.progress = 100
                job.completed_at = datetime.now(timezone.utc)
                await db.commit()

            except Exception as exc:
                await db.rollback()
                job.status = "failed"
                job.error_message = str(exc)
                await db.commit()
    finally:
        if worker_engine is not None:
            await worker_engine.dispose()


@celery_app.task(name="aplyfy.process_collection_import_job")
def process_collection_import_job_task(
    job_id: str,
    source_urls: list[str],
    collection_title: str | None = None,
    tone: str = "premium_minimalista",
    layout_variant: str = "auto",
    margin_percent: float = 45.0,
) -> None:
    asyncio.run(
        execute_collection_import_job(
            job_id=job_id,
            source_urls=source_urls,
            collection_title=collection_title,
            tone=tone,
            layout_variant=layout_variant,
            margin_percent=margin_percent,
            use_isolated_engine=True,
        )
    )


async def dispatch_collection_import_job(
    job_id: str,
    source_urls: list[str],
    collection_title: str | None = None,
    tone: str = "premium_minimalista",
    layout_variant: str = "auto",
    margin_percent: float = 45.0,
) -> None:
    if settings.USE_CELERY_WORKER:
        try:
            process_collection_import_job_task.delay(
                job_id, source_urls, collection_title, tone, layout_variant, margin_percent
            )
            return
        except Exception:
            pass
    asyncio.create_task(
        execute_collection_import_job(
            job_id=job_id,
            source_urls=source_urls,
            collection_title=collection_title,
            tone=tone,
            layout_variant=layout_variant,
            margin_percent=margin_percent,
            use_isolated_engine=False,
        )
    )
