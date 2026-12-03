from datetime import datetime, timezone
from pathlib import Path
import uuid
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from pydantic import BaseModel, Field
from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from backend.config import get_settings
from backend.database import get_db
from backend.models import (
    AnalyticsEvent,
    Asset,
    LandingPage,
    Order,
    PageSection,
    Product,
    ProductReview,
    Store,
    User,
)
from backend.schemas import (
    LandingPageDetailOut,
    LandingPageListItem,
    LandingPageUpdate,
    ProductReviewOut,
)
from backend.security import get_current_user
from backend.services.ai_pipeline import (
    build_archetype_highlights,
    classify_design_archetype,
    regenerate_section_with_ai,
)
from backend.services.color_palette import extract_palette_from_images
from backend.services.image_studio import generate_studio_photo
from backend.utils import slugify

router = APIRouter(prefix="/pages", tags=["Landing Pages y Editor"])
settings = get_settings()

ALLOWED_IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".webp", ".gif"}
MAX_UPLOAD_BYTES = 8 * 1024 * 1024  # 8 MB


class RegenerateSectionRequest(BaseModel):
    instruction: str = ""


class SellerReviewCreate(BaseModel):
    author_name: str = Field(min_length=2, max_length=120)
    rating: float = Field(default=5.0, ge=1.0, le=5.0)
    comment: str = Field(min_length=4, max_length=600)


async def load_owned_page(page_id: str, user_id: str, db: AsyncSession) -> LandingPage:
    stmt = (
        select(LandingPage)
        .join(Store, LandingPage.store_id == Store.id)
        .where(LandingPage.id == page_id, Store.owner_id == user_id)
        .options(
            selectinload(LandingPage.store),
            selectinload(LandingPage.sections),
            selectinload(LandingPage.product).selectinload(Product.assets),
            selectinload(LandingPage.product).selectinload(Product.reviews),
        )
    )
    res = await db.execute(stmt)
    page = res.scalar_one_or_none()
    if not page:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Página no encontrada.")
    return page


class ClaimPreviewRequest(BaseModel):
    store_id: str
    title: str = Field(min_length=2, max_length=280)
    description: str = ""
    source_url: str | None = None
    images: list[str] = Field(default_factory=list)
    variants: list[str] = Field(default_factory=list)
    specs: list[dict] = Field(default_factory=list)
    reviews: list[dict] = Field(default_factory=list)
    rating: float = 4.9
    review_count: int = 85
    sale_price: float = 89900.0
    compare_at_price: float | None = None
    currency: str = "COP"
    palette: dict = Field(default_factory=dict)
    tone: str = "premium_minimalista"
    layout_variant: str = "editorial"


@router.post("/claim-preview", status_code=status.HTTP_201_CREATED)
async def claim_onboarding_preview(
    data: ClaimPreviewRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    store_res = await db.execute(
        select(Store).where(Store.id == data.store_id, Store.owner_id == current_user.id)
    )
    store = store_res.scalar_one_or_none()
    if not store:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tienda no encontrada.")

    base_slug = slugify(data.title)[:60] or f"producto-{uuid.uuid4().hex[:6]}"
    existing_slug = await db.execute(
        select(LandingPage.id).where(
            LandingPage.store_id == store.id, LandingPage.slug == base_slug
        )
    )
    final_slug = (
        f"{base_slug}-{uuid.uuid4().hex[:4]}" if existing_slug.scalar_one_or_none() else base_slug
    )

    curr = (data.currency or store.currency or "COP").upper()
    sale_price = float(data.sale_price or 89900.0)
    compare_price = (
        float(data.compare_at_price)
        if data.compare_at_price and data.compare_at_price > sale_price
        else round(sale_price * 1.25, 0 if curr in {"COP", "CLP", "ARS"} else 2)
    )

    product = Product(
        store_id=store.id,
        source_url=data.source_url,
        title=data.title[:280],
        slug=final_slug,
        sale_price=sale_price,
        compare_at_price=compare_price,
        currency=curr,
        variants_json=data.variants or ["Estándar"],
        specs_json=data.specs
        or [
            {"label": "Garantía", "value": "Compra protegida y soporte directo"},
            {"label": "Presentación", "value": "Empaque original sellado"},
            {"label": "Envío", "value": "Despacho coordinado a todo el país"},
        ],
        raw_description=data.description or f"Descubre {data.title} con entrega coordinada.",
        rating=float(data.rating or 4.9),
        review_count=int(data.review_count or 85),
    )
    db.add(product)
    await db.flush()

    clean_images = [u.strip() for u in (data.images or []) if u and u.strip().startswith("http")]
    for idx, img_url in enumerate(clean_images[:12]):
        db.add(
            Asset(
                product_id=product.id,
                url=img_url,
                alt_text=data.title[:160],
                position=idx,
            )
        )

    for rev in (data.reviews or [])[:8]:
        author = str(rev.get("author_name") or "Cliente verificado")[:100]
        comment = str(rev.get("comment") or "").strip()
        if comment:
            db.add(
                ProductReview(
                    product_id=product.id,
                    author_name=author,
                    rating=float(rev.get("rating") or 5.0),
                    comment=comment[:600],
                    source_type="extracted",
                    is_permitted=True,
                )
            )

    arch_info = classify_design_archetype(
        title=data.title,
        description=data.description,
        sale_price=sale_price,
        currency=curr,
    )
    default_benefits = [
        {
            "title": "Uso práctico desde el primer minuto",
            "description": "Listo para usar sin configuraciones complicadas ni accesorios extra.",
        },
        {
            "title": "Materiales duraderos y acabado limpio",
            "description": "Pensado para resistir el uso frecuente manteniendo una estética cuidada.",
        },
        {
            "title": "Respaldo directo y entrega protegida",
            "description": f"Atención personalizada pre y post venta directamente con {store.name}.",
        },
        {
            "title": "Experiencia de compra sin fricción",
            "description": "Confirma tu pedido por WhatsApp o paga en línea en segundos.",
        },
    ]
    spec_highlights, bento_features = build_archetype_highlights(
        title=data.title,
        specs=product.specs_json,
        benefits=default_benefits,
        archetype=arch_info["design_archetype"],
    )

    resolved_layout = (
        data.layout_variant
        if data.layout_variant in ("editorial", "boutique", "showcase")
        else arch_info["layout_variant"]
    )
    theme_config = {
        **(data.palette or {}),
        "badge": "Diseño editorial IA",
        "style": data.tone,
        "layout_variant": resolved_layout,
        "design_archetype": arch_info["design_archetype"],
        "bundles_enabled": arch_info["bundles_enabled"],
        "spec_highlights": spec_highlights,
        "bento_features": bento_features,
    }

    subtitle = (
        data.description[:180]
        if data.description
        else "Calidad seleccionada con envío coordinado y atención personalizada."
    )

    page = LandingPage(
        store_id=store.id,
        product_id=product.id,
        slug=final_slug,
        title=data.title[:280],
        subtitle=subtitle,
        status="draft",
        theme_config=theme_config,
    )
    db.add(page)
    await db.flush()

    review_items = [
        {
            "author_name": str(r.get("author_name") or "Cliente verificado"),
            "rating": float(r.get("rating") or 5.0),
            "comment": str(r.get("comment") or ""),
            "images": r.get("images") or [],
        }
        for r in (data.reviews or [])[:6]
        if str(r.get("comment") or "").strip()
    ] or [
        {
            "author_name": "Calidad verificada",
            "rating": 4.9,
            "comment": "Acabados sólidos y funcionamiento práctico desde el primer uso.",
        },
        {
            "author_name": "Entrega rápida",
            "rating": 4.9,
            "comment": "Llegó bien empacado y la atención por WhatsApp fue inmediata.",
        },
    ]

    sections_payload = [
        {
            "section_type": "hero",
            "position": 0,
            "content": {
                "badge": theme_config["badge"],
                "headline": data.title[:160],
                "subheadline": subtitle,
                "cta_text": "Pedir ahora por WhatsApp",
                "cta_primary_text": "Pedir ahora por WhatsApp",
                "cta_secondary_text": "Pagar con Mercado Pago",
                "highlight_bullets": [
                    "Atención directa con la tienda",
                    "Confirmación inmediata de pedido",
                    "Compra protegida y transparente",
                ],
            },
        },
        {
            "section_type": "gallery",
            "position": 1,
            "content": {
                "title": "Galería del Producto",
                "images": clean_images,
            },
        },
        {
            "section_type": "problem_solution",
            "position": 2,
            "content": {
                "title": "¿Por qué elegir esta versión?",
                "problem_label": "El problema habitual",
                "problem_description": "Muchas opciones genéricas sacrifican durabilidad, diseño o soporte al momento de comprar online.",
                "problem_text": "Muchas opciones genéricas sacrifican durabilidad, diseño o soporte al momento de comprar online.",
                "solution_label": "Nuestra propuesta",
                "solution_description": f"{data.title} combina practicidad real, materiales seleccionados y respaldo directo de {store.name}.",
                "solution_text": f"{data.title} combina practicidad real, materiales seleccionados y respaldo directo de {store.name}.",
            },
        },
        {
            "section_type": "benefits",
            "position": 3,
            "content": {
                "title": "Diseñado para tu día a día",
                "items": [
                    {
                        "title": "Uso práctico desde el primer minuto",
                        "description": "Listo para usar sin configuraciones complicadas ni accesorios extra.",
                    },
                    {
                        "title": "Materiales duraderos y acabado limpio",
                        "description": "Pensado para resistir el uso frecuente manteniendo una estética cuidada.",
                    },
                    {
                        "title": "Combos con descuento por volumen",
                        "description": "Ahorra hasta un 25% llevando Pack x2 o Pack x3 en el mismo pedido.",
                    },
                ],
            },
        },
        {
            "section_type": "specifications",
            "position": 4,
            "content": {
                "title": "Especificaciones",
                "items": product.specs_json,
            },
        },
        {
            "section_type": "reviews",
            "position": 5,
            "content": {
                "title": "Opiniones de compradores",
                "average_rating": product.rating,
                "total_reviews": product.review_count,
                "items": review_items,
            },
        },
        {
            "section_type": "faq",
            "position": 6,
            "content": {
                "title": "Preguntas frecuentes",
                "items": [
                    {
                        "question": "¿Cómo realizo mi pedido?",
                        "answer": "Puedes pedir directamente por WhatsApp o pagar online con Mercado Pago en segundos.",
                    },
                    {
                        "question": "¿Cuánto tarda el envío?",
                        "answer": "Coordinamos el despacho de inmediato y te compartimos seguimiento directo por WhatsApp.",
                    },
                    {
                        "question": "¿Tiene garantía?",
                        "answer": f"Sí, cuentas con atención y respaldo directo de {store.name}.",
                    },
                ],
            },
        },
        {
            "section_type": "cta_pricing",
            "position": 7,
            "content": {
                "title": "Lleva el tuyo hoy mismo",
                "subtitle": "Elige tu presentación o aprovecha el descuento en packs.",
            },
        },
    ]

    for sec in sections_payload:
        db.add(
            PageSection(
                landing_page_id=page.id,
                section_type=sec["section_type"],
                position=sec["position"],
                is_visible=True,
                content=sec["content"],
            )
        )

    await db.commit()
    return {"landing_page_id": page.id}


@router.get("", response_model=list[LandingPageListItem])
async def list_pages(
    store_id: str | None = None,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[LandingPageListItem]:
    stmt = (
        select(LandingPage)
        .join(Store, LandingPage.store_id == Store.id)
        .where(Store.owner_id == current_user.id)
        .options(
            selectinload(LandingPage.store),
            selectinload(LandingPage.product).selectinload(Product.assets),
        )
        .order_by(LandingPage.updated_at.desc())
    )
    if store_id:
        stmt = stmt.where(LandingPage.store_id == store_id)

    res = await db.execute(stmt)
    pages = res.scalars().all()
    items: list[LandingPageListItem] = []

    for p in pages:
        views_q = await db.execute(
            select(func.count(AnalyticsEvent.id)).where(
                AnalyticsEvent.landing_page_id == p.id,
                AnalyticsEvent.event_type == "page_view",
            )
        )
        orders_q = await db.execute(
            select(func.count(Order.id)).where(Order.landing_page_id == p.id)
        )
        thumb = p.product.assets[0].url if p.product and p.product.assets else None
        items.append(
            LandingPageListItem(
                id=p.id,
                store_id=p.store_id,
                store_slug=p.store.slug,
                store_name=p.store.name,
                product_id=p.product_id,
                slug=p.slug,
                title=p.title,
                status=p.status,
                sale_price=p.product.sale_price if p.product else 0.0,
                currency=p.product.currency if p.product else p.store.currency,
                thumbnail_url=thumb,
                views_count=int(views_q.scalar() or 0),
                orders_count=int(orders_q.scalar() or 0),
                updated_at=p.updated_at,
            )
        )
    return items


@router.get("/{page_id}", response_model=LandingPageDetailOut)
async def get_page_detail(
    page_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> LandingPageDetailOut:
    user_id = current_user.id
    page = await load_owned_page(page_id, user_id, db)
    return LandingPageDetailOut.model_validate(page)


@router.put("/{page_id}", response_model=LandingPageDetailOut)
async def update_page(
    page_id: str,
    data: LandingPageUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> LandingPageDetailOut:
    user_id = current_user.id
    page = await load_owned_page(page_id, user_id, db)

    if data.title is not None:
        page.title = data.title.strip()
        page.product.title = data.title.strip()
    if data.subtitle is not None:
        page.subtitle = data.subtitle
    if data.slug is not None and data.slug.strip():
        clean_slug = slugify(data.slug)
        conflict = await db.execute(
            select(LandingPage).where(
                LandingPage.store_id == page.store_id,
                LandingPage.slug == clean_slug,
                LandingPage.id != page.id,
            )
        )
        if conflict.scalar_one_or_none():
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Ya existe otra página con ese slug en esta tienda.",
            )
        page.slug = clean_slug
        page.product.slug = clean_slug

    if data.meta_title is not None:
        page.meta_title = data.meta_title
    if data.meta_description is not None:
        page.meta_description = data.meta_description
    if data.theme_config is not None:
        page.theme_config = data.theme_config
    if data.whatsapp_override is not None:
        page.whatsapp_override = data.whatsapp_override
    if data.mercadopago_payment_link is not None:
        page.mercadopago_payment_link = data.mercadopago_payment_link

    if data.sale_price is not None:
        page.product.sale_price = float(data.sale_price)
    if data.compare_at_price is not None:
        page.product.compare_at_price = float(data.compare_at_price)
    if data.currency is not None and data.currency.strip():
        page.product.currency = data.currency.strip().upper()[:6]
    if data.shipping_info is not None:
        page.product.shipping_info = data.shipping_info
    if data.variants_json is not None:
        page.product.variants_json = data.variants_json

    if data.image_urls is not None:
        await db.execute(delete(Asset).where(Asset.product_id == page.product_id))
        for idx, url in enumerate(data.image_urls):
            if url.strip():
                db.add(
                    Asset(
                        store_id=page.store_id,
                        product_id=page.product_id,
                        asset_type="image",
                        url=url.strip(),
                        alt_text=f"{page.title} - imagen {idx + 1}",
                        is_authorized=True,
                        position=idx,
                    )
                )
                # Keep gallery block synced as well
                if data.sections:
                    for s in data.sections:
                        if s.section_type == "gallery":
                            s.content["images"] = [u.strip() for u in data.image_urls if u.strip()]

    if data.status is not None:
        page.status = data.status
        if data.status == "published" and not page.published_at:
            page.published_at = datetime.now(timezone.utc)

    if data.sections is not None:
        await db.execute(delete(PageSection).where(PageSection.landing_page_id == page.id))
        for idx, sec in enumerate(data.sections):
            db.add(
                PageSection(
                    landing_page_id=page.id,
                    section_type=sec.section_type,
                    position=idx,
                    is_visible=sec.is_visible,
                    content=sec.content,
                )
            )

    page.updated_at = datetime.now(timezone.utc)
    await db.commit()
    db.expire_all()
    refreshed = await load_owned_page(page_id, user_id, db)
    return LandingPageDetailOut.model_validate(refreshed)


@router.post("/{page_id}/publish", response_model=LandingPageDetailOut)
async def toggle_publish_page(
    page_id: str,
    publish: bool = True,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> LandingPageDetailOut:
    user_id = current_user.id
    page = await load_owned_page(page_id, user_id, db)
    page.status = "published" if publish else "draft"
    if publish:
        page.published_at = datetime.now(timezone.utc)
    page.updated_at = datetime.now(timezone.utc)
    await db.commit()
    db.expire_all()
    refreshed = await load_owned_page(page_id, user_id, db)
    return LandingPageDetailOut.model_validate(refreshed)


@router.post("/{page_id}/reviews", response_model=ProductReviewOut, status_code=status.HTTP_201_CREATED)
async def add_seller_verified_review(
    page_id: str,
    data: SellerReviewCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> ProductReviewOut:
    user_id = current_user.id
    page = await load_owned_page(page_id, user_id, db)
    review = ProductReview(
        product_id=page.product_id,
        author_name=data.author_name.strip(),
        rating=data.rating,
        comment=data.comment.strip(),
        source_type="seller_verified",
        is_permitted=True,
    )
    db.add(review)
    await db.commit()
    await db.refresh(review)
    return ProductReviewOut.model_validate(review)


@router.post("/{page_id}/upload-image")
async def upload_page_image(
    page_id: str,
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    await load_owned_page(page_id, current_user.id, db)

    original_name = file.filename or "image.jpg"
    ext = Path(original_name).suffix.lower()
    if ext not in ALLOWED_IMAGE_EXTS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Formato no soportado. Usa JPG, PNG, WEBP o GIF.",
        )

    raw_bytes = await file.read()
    if len(raw_bytes) > MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="La imagen supera el límite de 8 MB.",
        )

    uploads_dir = Path(settings.STORAGE_DIR) / "uploads"
    uploads_dir.mkdir(parents=True, exist_ok=True)
    filename = f"{uuid.uuid4().hex}{ext}"
    dest = uploads_dir / filename
    dest.write_bytes(raw_bytes)

    return {
        "url": f"/api/v1/uploads/{filename}",
        "filename": filename,
    }


@router.post("/{page_id}/sections/{section_type}/regenerate")
async def regenerate_page_section(
    page_id: str,
    section_type: str,
    data: RegenerateSectionRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    page = await load_owned_page(page_id, current_user.id, db)
    sec = next((s for s in page.sections if s.section_type == section_type), None)
    if not sec:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Bloque no encontrado.")

    new_content = await regenerate_section_with_ai(
        section_type=section_type,
        product_title=page.title,
        product_description=page.product.raw_description or page.subtitle or "",
        current_content=sec.content or {},
        instruction=data.instruction,
    )
    return {"section_type": section_type, "content": new_content}


@router.post("/{page_id}/extract-palette")
async def reextract_page_palette(
    page_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    page = await load_owned_page(page_id, current_user.id, db)
    gallery_sec = next((s for s in page.sections if s.section_type == "gallery"), None)
    image_urls: list[str] = (
        (gallery_sec.content or {}).get("images")
        if gallery_sec and (gallery_sec.content or {}).get("images")
        else [a.url for a in page.product.assets]
    )
    palette = await extract_palette_from_images(image_urls)
    merged_theme = {**(page.theme_config or {}), **palette}
    page.theme_config = merged_theme
    page.updated_at = datetime.now(timezone.utc)
    await db.commit()
    return {"theme_config": merged_theme}


class StudioPhotoRequest(BaseModel):
    source_image_url: str | None = Field(default=None, max_length=2000)
    mode: str = Field(default="hero_studio", max_length=32)
    set_as_cover: bool = Field(default=True)


@router.post("/{page_id}/studio-photo")
async def generate_page_studio_photo(
    page_id: str,
    data: StudioPhotoRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    page = await load_owned_page(page_id, current_user.id, db)
    gallery_sec = next((s for s in page.sections if s.section_type == "gallery"), None)
    current_images: list[str] = list(
        (gallery_sec.content or {}).get("images")
        if gallery_sec and (gallery_sec.content or {}).get("images")
        else [a.url for a in sorted(page.product.assets, key=lambda x: x.position)]
    )

    source_url = (data.source_image_url or "").strip() or (current_images[0] if current_images else "")
    if not source_url:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No hay una foto base disponible para mejorar.",
        )

    archetype = str((page.theme_config or {}).get("design_archetype") or "flagship_tech")
    res = await generate_studio_photo(
        source_image_url=source_url,
        product_title=page.title,
        mode=data.mode,
        archetype=archetype,
        allow_local_fallback=True,
    )
    if not res or not res.get("url"):
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="No se pudo generar la fotografía de estudio.",
        )

    new_url = res["url"]
    cleaned = [u for u in current_images if u != new_url]
    if data.set_as_cover and data.mode == "hero_studio":
        next_images = [new_url, *cleaned]
    elif len(cleaned) >= 1 and data.mode in ("editorial_lifestyle", "macro_detail"):
        # Insert right after cover so it powers the Bento editorial cards immediately
        next_images = [cleaned[0], new_url, *cleaned[1:]]
    else:
        next_images = [new_url, *cleaned]

    # Sync Product Assets
    await db.execute(delete(Asset).where(Asset.product_id == page.product_id))
    for idx, url in enumerate(next_images):
        db.add(
            Asset(
                product_id=page.product_id,
                url=url,
                alt_text=page.title[:280],
                position=idx,
            )
        )

    if gallery_sec:
        gallery_sec.content = {**(gallery_sec.content or {}), "images": next_images}

    page.updated_at = datetime.now(timezone.utc)
    await db.commit()

    return {
        "url": new_url,
        "provider": res["provider"],
        "mode": res["mode"],
        "images": next_images,
    }


@router.delete("/{page_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_page(
    page_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> None:
    user_id = current_user.id
    page = await load_owned_page(page_id, user_id, db)
    await db.delete(page)
    await db.commit()
