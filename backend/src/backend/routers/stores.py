from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.database import get_db
from backend.models import Store, StoreIntegration, User
from backend.schemas import IntegrationUpsert, StoreCreate, StoreOut, StoreUpdate
from backend.security import get_current_user
from backend.services.mercadopago import extract_mp_public_status, get_store_mp_integration
from backend.utils import slugify

router = APIRouter(prefix="/stores", tags=["Tiendas"])


async def get_owned_store(store_id: str, user_id: str, db: AsyncSession) -> Store:
    res = await db.execute(select(Store).where(Store.id == store_id, Store.owner_id == user_id))
    store = res.scalar_one_or_none()
    if not store:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tienda no encontrada.")
    return store


@router.get("", response_model=list[StoreOut])
async def list_stores(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[StoreOut]:
    res = await db.execute(
        select(Store).where(Store.owner_id == current_user.id).order_by(Store.created_at.asc())
    )
    stores_list = res.scalars().all()
    results: list[StoreOut] = []
    for s in stores_list:
        integ = await get_store_mp_integration(db, s.id)
        mp_status = extract_mp_public_status(integ)
        out = StoreOut.model_validate(s)
        out.mp_connected = mp_status["mp_connected"]
        out.mp_user_id = mp_status["mp_user_id"]
        out.mp_connected_email = mp_status["mp_connected_email"]
        results.append(out)
    return results


@router.post("", response_model=StoreOut, status_code=status.HTTP_201_CREATED)
async def create_store(
    data: StoreCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> StoreOut:
    base_slug = slugify(data.slug or data.name)
    slug_candidate = base_slug
    counter = 1
    while (await db.execute(select(Store).where(Store.slug == slug_candidate))).scalar_one_or_none():
        counter += 1
        slug_candidate = f"{base_slug}-{counter}"

    store = Store(
        owner_id=current_user.id,
        name=data.name.strip(),
        slug=slug_candidate,
        description=data.description,
        whatsapp_number=data.whatsapp_number,
        currency=data.currency.upper(),
        mercadopago_default_link=data.mercadopago_default_link,
        theme_color=data.theme_color,
    )
    db.add(store)
    await db.commit()
    await db.refresh(store)
    integ = await get_store_mp_integration(db, store.id)
    mp_status = extract_mp_public_status(integ)
    out = StoreOut.model_validate(store)
    out.mp_connected = mp_status["mp_connected"]
    out.mp_user_id = mp_status["mp_user_id"]
    out.mp_connected_email = mp_status["mp_connected_email"]
    return out


@router.patch("/{store_id}", response_model=StoreOut)
async def update_store(
    store_id: str,
    data: StoreUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> StoreOut:
    store = await get_owned_store(store_id, current_user.id, db)
    updates = data.model_dump(exclude_unset=True)
    for field, value in updates.items():
        setattr(store, field, value)
    await db.commit()
    await db.refresh(store)
    integ = await get_store_mp_integration(db, store.id)
    mp_status = extract_mp_public_status(integ)
    out = StoreOut.model_validate(store)
    out.mp_connected = mp_status["mp_connected"]
    out.mp_user_id = mp_status["mp_user_id"]
    out.mp_connected_email = mp_status["mp_connected_email"]
    return out


@router.get("/{store_id}/integrations")
async def list_integrations(
    store_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[dict]:
    await get_owned_store(store_id, current_user.id, db)
    res = await db.execute(select(StoreIntegration).where(StoreIntegration.store_id == store_id))
    return [
        {
            "id": item.id,
            "provider": item.provider,
            "connection_mode": item.connection_mode,
            "status": item.status,
            "public_config": {
                k: v for k, v in (item.public_config or {}).items() if not k.startswith("_")
            },
            "connected_at": item.connected_at,
        }
        for item in res.scalars().all()
    ]


@router.put("/{store_id}/integrations")
async def upsert_integration(
    store_id: str,
    data: IntegrationUpsert,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    store = await get_owned_store(store_id, current_user.id, db)
    res = await db.execute(
        select(StoreIntegration).where(
            StoreIntegration.store_id == store_id,
            StoreIntegration.provider == data.provider,
        )
    )
    integration = res.scalar_one_or_none()
    conn_status = (
        "pending_approval" if data.connection_mode == "oauth_marketplace" else "connected"
    )

    if integration:
        integration.connection_mode = data.connection_mode
        integration.public_config = data.public_config
        integration.status = conn_status
    else:
        integration = StoreIntegration(
            store_id=store_id,
            provider=data.provider,
            connection_mode=data.connection_mode,
            status=conn_status,
            public_config=data.public_config,
        )
        db.add(integration)

    # Sync quick fields on Store for seamless storefront rendering
    if data.provider == "whatsapp" and data.public_config.get("whatsapp_number") is not None:
        store.whatsapp_number = str(data.public_config["whatsapp_number"])
    if data.provider == "mercadopago" and data.public_config.get("payment_link") is not None:
        store.mercadopago_default_link = str(data.public_config["payment_link"])

    await db.commit()
    await db.refresh(integration)
    return {
        "id": integration.id,
        "provider": integration.provider,
        "connection_mode": integration.connection_mode,
        "status": integration.status,
        "public_config": integration.public_config,
    }
