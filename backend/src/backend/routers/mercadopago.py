from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.config import get_settings
from backend.database import get_db
from backend.models import Order, Payment, Store, StoreIntegration, User
from backend.schemas import StoreOut
from backend.security import get_current_user
from backend.services.mercadopago import (
    build_oauth_authorize_url,
    exchange_oauth_code,
    extract_mp_public_status,
    fetch_mp_user_info,
    fetch_payment_details,
    get_effective_seller_access_token,
    get_store_mp_integration,
    save_store_mp_connection,
)

router = APIRouter(prefix="/mercadopago", tags=["Mercado Pago"])


class OAuthExchangeRequest(BaseModel):
    store_id: str
    code: str = Field(min_length=4)
    redirect_uri: str | None = None


class DirectTokenConnectRequest(BaseModel):
    store_id: str
    access_token: str = Field(min_length=10)


async def _serialize_store_with_mp(db: AsyncSession, store: Store) -> StoreOut:
    integ = await get_store_mp_integration(db, store.id)
    mp_status = extract_mp_public_status(integ)
    out = StoreOut.model_validate(store)
    out.mp_connected = mp_status["mp_connected"]
    out.mp_user_id = mp_status["mp_user_id"]
    out.mp_connected_email = mp_status["mp_connected_email"]
    return out


@router.get("/connect-url")
async def get_connect_url(
    store_id: str = Query(...),
    redirect_uri: str | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    store = (
        await db.execute(
            select(Store).where(Store.id == store_id, Store.owner_id == current_user.id)
        )
    ).scalar_one_or_none()
    if not store:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tienda no encontrada.")

    settings = get_settings()
    if not settings.NEXT_PUBLIC_MERCADOPAGO_APP_ID or not settings.MERCADOPAGO_CLIENT_SECRET:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Faltan credenciales OAuth de Mercado Pago en el servidor.",
        )

    authorize_url, eff_redirect = build_oauth_authorize_url(
        store_id=store.id,
        redirect_uri=redirect_uri,
    )
    return {
        "authorize_url": authorize_url,
        "redirect_uri": eff_redirect,
        "app_id": settings.NEXT_PUBLIC_MERCADOPAGO_APP_ID,
    }


@router.post("/oauth/exchange", response_model=StoreOut)
async def complete_oauth_exchange(
    data: OAuthExchangeRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> StoreOut:
    store = (
        await db.execute(
            select(Store).where(Store.id == data.store_id, Store.owner_id == current_user.id)
        )
    ).scalar_one_or_none()
    if not store:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tienda no encontrada.")

    try:
        token_data = await exchange_oauth_code(
            code=data.code,
            redirect_uri=data.redirect_uri,
        )
        access_token = token_data["access_token"]
        user_info = await fetch_mp_user_info(access_token)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    await save_store_mp_connection(
        db=db,
        store_id=store.id,
        access_token=access_token,
        connection_mode="oauth",
        user_info=user_info,
        refresh_token=token_data.get("refresh_token"),
        public_key=token_data.get("public_key"),
        expires_in=token_data.get("expires_in"),
    )
    return await _serialize_store_with_mp(db, store)


@router.post("/connect-token", response_model=StoreOut)
async def connect_with_direct_token(
    data: DirectTokenConnectRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> StoreOut:
    store = (
        await db.execute(
            select(Store).where(Store.id == data.store_id, Store.owner_id == current_user.id)
        )
    ).scalar_one_or_none()
    if not store:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tienda no encontrada.")

    try:
        user_info = await fetch_mp_user_info(data.access_token)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    await save_store_mp_connection(
        db=db,
        store_id=store.id,
        access_token=data.access_token,
        connection_mode="access_token",
        user_info=user_info,
    )
    return await _serialize_store_with_mp(db, store)


@router.delete("/disconnect/{store_id}", response_model=StoreOut)
async def disconnect_store_mp(
    store_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> StoreOut:
    store = (
        await db.execute(
            select(Store).where(Store.id == store_id, Store.owner_id == current_user.id)
        )
    ).scalar_one_or_none()
    if not store:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tienda no encontrada.")

    res = await db.execute(
        select(StoreIntegration).where(
            StoreIntegration.store_id == store.id,
            StoreIntegration.provider == "mercadopago",
        )
    )
    integ = res.scalar_one_or_none()
    if integ:
        integ.status = "disconnected"
        integ.public_config = {}
        integ.encrypted_token_ref = None
        await db.commit()

    return await _serialize_store_with_mp(db, store)


@router.post("/webhook")
async def mercadopago_webhook(
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> dict:
    """
    Receives Mercado Pago payment notifications and updates Order/Payment statuses.
    """
    payload = {}
    try:
        payload = await request.json()
    except Exception:
        pass

    payment_id = (
        str((payload.get("data") or {}).get("id") or "")
        or request.query_params.get("data.id")
        or request.query_params.get("id")
        or ""
    ).strip()

    topic = payload.get("type") or payload.get("topic") or request.query_params.get("topic") or ""
    if not payment_id or (topic and "payment" not in str(topic).lower()):
        return {"received": True, "ignored": True}

    # Try platform token first, then connected seller tokens if needed
    settings = get_settings()
    payment_data = None
    if settings.MERCADOPAGO_ACCESS_TOKEN:
        try:
            payment_data = await fetch_payment_details(payment_id, settings.MERCADOPAGO_ACCESS_TOKEN)
        except Exception:
            payment_data = None

    if not payment_data:
        integs = (
            await db.execute(
                select(StoreIntegration).where(
                    StoreIntegration.provider == "mercadopago",
                    StoreIntegration.status == "connected",
                )
            )
        ).scalars().all()
        for integ in integs:
            token, _ = await get_effective_seller_access_token(db, integ.store_id)
            if not token:
                continue
            try:
                payment_data = await fetch_payment_details(payment_id, token)
                break
            except Exception:
                continue

    if not payment_data:
        return {"received": True, "updated": False}

    ext_ref = payment_data.get("external_reference")
    mp_status = (payment_data.get("status") or "").lower()
    if not ext_ref:
        return {"received": True, "updated": False}

    order = (
        await db.execute(select(Order).where(Order.order_number == str(ext_ref)))
    ).scalar_one_or_none()
    if not order:
        return {"received": True, "updated": False}

    if mp_status == "approved":
        order.status = "paid"
    elif mp_status in ("rejected", "cancelled", "refunded"):
        order.status = "cancelled"
    order.payment_reference = f"mp_pay_{payment_id}"

    pay = (
        await db.execute(select(Payment).where(Payment.order_id == order.id))
    ).scalar_one_or_none()
    if pay:
        pay.status = "paid" if mp_status == "approved" else mp_status
        pay.external_reference = f"mp_pay_{payment_id}"

    await db.commit()
    return {"received": True, "updated": True, "order_number": order.order_number, "status": order.status}
