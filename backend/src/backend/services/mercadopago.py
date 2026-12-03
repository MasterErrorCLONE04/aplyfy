from __future__ import annotations

import base64
import hashlib
from datetime import datetime, timedelta, timezone
from typing import Any
from urllib.parse import urlencode

import httpx
from cryptography.fernet import Fernet
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.config import get_settings
from backend.models import Store, StoreIntegration

MP_API_BASE = "https://api.mercadopago.com"
MP_AUTH_BASE = "https://auth.mercadopago.com/authorization"


def _fernet() -> Fernet:
    secret = get_settings().JWT_SECRET.encode("utf-8")
    digest = hashlib.sha256(secret).digest()
    return Fernet(base64.urlsafe_b64encode(digest))


def encrypt_secret(value: str) -> str:
    return _fernet().encrypt(value.encode("utf-8")).decode("utf-8")


def decrypt_secret(token: str) -> str:
    return _fernet().decrypt(token.encode("utf-8")).decode("utf-8")


def build_oauth_authorize_url(store_id: str, redirect_uri: str | None = None) -> tuple[str, str]:
    """
    Returns (authorize_url, effective_redirect_uri) for Mercado Pago OAuth seller linking.
    """
    settings = get_settings()
    app_id = (settings.NEXT_PUBLIC_MERCADOPAGO_APP_ID or "").strip()
    eff_redirect = (redirect_uri or settings.MERCADOPAGO_REDIRECT_URI or "").strip()
    params = {
        "client_id": app_id,
        "response_type": "code",
        "platform_id": "mp",
        "state": store_id,
        "redirect_uri": eff_redirect,
    }
    return f"{MP_AUTH_BASE}?{urlencode(params)}", eff_redirect


async def exchange_oauth_code(code: str, redirect_uri: str | None = None) -> dict[str, Any]:
    """
    Exchanges OAuth authorization code for seller access_token + refresh_token.
    """
    settings = get_settings()
    eff_redirect = (redirect_uri or settings.MERCADOPAGO_REDIRECT_URI or "").strip()
    payload = {
        "client_id": settings.NEXT_PUBLIC_MERCADOPAGO_APP_ID,
        "client_secret": settings.MERCADOPAGO_CLIENT_SECRET,
        "grant_type": "authorization_code",
        "code": code.strip(),
        "redirect_uri": eff_redirect,
    }
    async with httpx.AsyncClient(timeout=20.0) as client:
        resp = await client.post(
            f"{MP_API_BASE}/oauth/token",
            json=payload,
            headers={"Accept": "application/json", "Content-Type": "application/json"},
        )
        data = resp.json() if resp.content else {}
        if resp.status_code >= 400:
            msg = data.get("message") or data.get("error_description") or data.get("error") or resp.text
            raise ValueError(f"Mercado Pago rechazó la autorización OAuth: {msg}")
        return data


async def refresh_seller_oauth_token(refresh_token: str) -> dict[str, Any]:
    settings = get_settings()
    payload = {
        "client_id": settings.NEXT_PUBLIC_MERCADOPAGO_APP_ID,
        "client_secret": settings.MERCADOPAGO_CLIENT_SECRET,
        "grant_type": "refresh_token",
        "refresh_token": refresh_token,
    }
    async with httpx.AsyncClient(timeout=20.0) as client:
        resp = await client.post(
            f"{MP_API_BASE}/oauth/token",
            json=payload,
            headers={"Accept": "application/json", "Content-Type": "application/json"},
        )
        data = resp.json() if resp.content else {}
        if resp.status_code >= 400:
            msg = data.get("message") or data.get("error_description") or resp.text
            raise ValueError(f"No se pudo renovar el token de Mercado Pago: {msg}")
        return data


async def fetch_mp_user_info(access_token: str) -> dict[str, Any]:
    """
    Validates an access token against Mercado Pago GET /users/me and returns account metadata.
    """
    async with httpx.AsyncClient(timeout=15.0) as client:
        resp = await client.get(
            f"{MP_API_BASE}/users/me",
            headers={"Authorization": f"Bearer {access_token.strip()}"},
        )
        data = resp.json() if resp.content else {}
        if resp.status_code >= 400:
            msg = data.get("message") or data.get("error") or "Token inválido"
            raise ValueError(f"Token de Mercado Pago inválido: {msg}")
        return data


async def get_store_mp_integration(
    db: AsyncSession, store_id: str
) -> StoreIntegration | None:
    res = await db.execute(
        select(StoreIntegration).where(
            StoreIntegration.store_id == store_id,
            StoreIntegration.provider == "mercadopago",
            StoreIntegration.status == "connected",
        )
    )
    return res.scalar_one_or_none()


async def save_store_mp_connection(
    db: AsyncSession,
    store_id: str,
    access_token: str,
    connection_mode: str,
    user_info: dict[str, Any],
    refresh_token: str | None = None,
    public_key: str | None = None,
    expires_in: int | None = None,
) -> StoreIntegration:
    res = await db.execute(
        select(StoreIntegration).where(
            StoreIntegration.store_id == store_id,
            StoreIntegration.provider == "mercadopago",
        )
    )
    integ = res.scalar_one_or_none()
    expires_at = (
        (datetime.now(timezone.utc) + timedelta(seconds=int(expires_in))).isoformat()
        if expires_in
        else None
    )
    public_cfg: dict[str, Any] = {
        "mp_user_id": str(user_info.get("id") or ""),
        "email": user_info.get("email") or user_info.get("nickname") or "",
        "nickname": user_info.get("nickname") or "",
        "site_id": user_info.get("site_id") or "",
        "public_key": public_key or "",
        "expires_at": expires_at,
        "_enc_access_token": encrypt_secret(access_token.strip()),
    }
    if refresh_token:
        public_cfg["_enc_refresh_token"] = encrypt_secret(refresh_token.strip())

    if integ:
        integ.connection_mode = connection_mode
        integ.status = "connected"
        integ.public_config = public_cfg
        integ.encrypted_token_ref = f"mp:{public_cfg['mp_user_id']}"
        integ.connected_at = datetime.now(timezone.utc)
    else:
        integ = StoreIntegration(
            store_id=store_id,
            provider="mercadopago",
            connection_mode=connection_mode,
            status="connected",
            public_config=public_cfg,
            encrypted_token_ref=f"mp:{public_cfg['mp_user_id']}",
        )
        db.add(integ)

    await db.commit()
    await db.refresh(integ)
    return integ


async def get_effective_seller_access_token(
    db: AsyncSession, store_id: str
) -> tuple[str | None, str]:
    """
    Returns (access_token, source_label) where source_label is 'seller_account' or 'platform_fallback'.
    Automatically refreshes OAuth tokens if close to expiration.
    """
    integ = await get_store_mp_integration(db, store_id)
    if integ and isinstance(integ.public_config, dict):
        enc_access = integ.public_config.get("_enc_access_token")
        enc_refresh = integ.public_config.get("_enc_refresh_token")
        expires_at_raw = integ.public_config.get("expires_at")

        if enc_access:
            needs_refresh = False
            if expires_at_raw and enc_refresh:
                try:
                    exp_dt = datetime.fromisoformat(expires_at_raw)
                    if exp_dt - datetime.now(timezone.utc) < timedelta(hours=1):
                        needs_refresh = True
                except Exception:
                    pass

            if needs_refresh and enc_refresh:
                try:
                    refreshed = await refresh_seller_oauth_token(decrypt_secret(enc_refresh))
                    new_access = refreshed["access_token"]
                    new_refresh = refreshed.get("refresh_token") or decrypt_secret(enc_refresh)
                    new_exp = (
                        datetime.now(timezone.utc)
                        + timedelta(seconds=int(refreshed.get("expires_in") or 21600))
                    ).isoformat()
                    cfg = dict(integ.public_config)
                    cfg["_enc_access_token"] = encrypt_secret(new_access)
                    cfg["_enc_refresh_token"] = encrypt_secret(new_refresh)
                    cfg["expires_at"] = new_exp
                    integ.public_config = cfg
                    await db.commit()
                    return new_access, "seller_account"
                except Exception:
                    pass

            try:
                return decrypt_secret(enc_access), "seller_account"
            except Exception:
                pass

    platform_token = (get_settings().MERCADOPAGO_ACCESS_TOKEN or "").strip()
    if platform_token:
        return platform_token, "platform_fallback"
    return None, "none"


def extract_mp_public_status(integ: StoreIntegration | None) -> dict[str, Any]:
    if not integ or integ.status != "connected":
        return {"mp_connected": False, "mp_user_id": None, "mp_connected_email": None}
    cfg = integ.public_config or {}
    return {
        "mp_connected": True,
        "mp_user_id": cfg.get("mp_user_id") or None,
        "mp_connected_email": cfg.get("email") or cfg.get("nickname") or None,
    }


async def create_checkout_preference(
    *,
    access_token: str,
    title: str,
    quantity: int,
    unit_price: float,
    currency: str,
    order_number: str,
    buyer_name: str,
    buyer_email: str | None = None,
    notification_url: str | None = None,
) -> dict[str, Any]:
    """
    Creates a real Mercado Pago Checkout Pro preference so payments go directly
    to the connected seller's Mercado Pago account.
    """
    settings = get_settings()
    frontend_base = (settings.PUBLIC_FRONTEND_URL or "http://localhost:3000").rstrip("/")
    order_url = f"{frontend_base}/pedido/{order_number}"

    # Mercado Pago requires valid currency codes (COP, ARS, MXN, CLP, PEN, BRL, UYU, USD)
    valid_currencies = {"COP", "ARS", "MXN", "CLP", "PEN", "BRL", "UYU", "USD"}
    curr = (currency or "COP").upper()
    if curr not in valid_currencies:
        curr = "COP"

    payload: dict[str, Any] = {
        "items": [
            {
                "id": order_number,
                "title": title[:250],
                "quantity": max(1, int(quantity)),
                "unit_price": round(float(unit_price), 2),
                "currency_id": curr,
            }
        ],
        "external_reference": order_number,
        "back_urls": {
            "success": f"{order_url}?payment=approved",
            "pending": f"{order_url}?payment=pending",
            "failure": f"{order_url}?payment=failure",
        },
        "statement_descriptor": "APLYFY",
    }

    # auto_return only works on public HTTPS URLs; omit on localhost so MP accepts the preference
    if frontend_base.startswith("https://"):
        payload["auto_return"] = "approved"
    if notification_url and notification_url.startswith("https://"):
        payload["notification_url"] = notification_url
    if buyer_email and "@" in buyer_email:
        payload["payer"] = {"name": buyer_name[:100], "email": buyer_email.strip()}

    async with httpx.AsyncClient(timeout=20.0) as client:
        resp = await client.post(
            f"{MP_API_BASE}/checkout/preferences",
            json=payload,
            headers={
                "Authorization": f"Bearer {access_token.strip()}",
                "Content-Type": "application/json",
            },
        )
        data = resp.json() if resp.content else {}
        if resp.status_code >= 400:
            msg = data.get("message") or data.get("error") or resp.text
            raise ValueError(f"Error creando preferencia en Mercado Pago: {msg}")
        return {
            "preference_id": data.get("id"),
            "init_point": data.get("init_point") or data.get("sandbox_init_point"),
            "sandbox_init_point": data.get("sandbox_init_point"),
        }


async def fetch_payment_details(payment_id: str, access_token: str) -> dict[str, Any]:
    async with httpx.AsyncClient(timeout=15.0) as client:
        resp = await client.get(
            f"{MP_API_BASE}/v1/payments/{payment_id}",
            headers={"Authorization": f"Bearer {access_token.strip()}"},
        )
        data = resp.json() if resp.content else {}
        if resp.status_code >= 400:
            raise ValueError(f"Error consultando pago {payment_id}: {data}")
        return data
