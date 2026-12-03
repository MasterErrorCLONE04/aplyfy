from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.database import get_db
from backend.models import AnalyticsEvent, LandingPage, Order, Payment, Store, User
from backend.schemas import DashboardMetricsOut, OrderOut, OrderStatusUpdate
from backend.security import get_current_user

router = APIRouter(tags=["Pedidos y Analítica"])


@router.get("/orders", response_model=list[OrderOut])
async def list_orders(
    store_id: str | None = None,
    order_status: str | None = None,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[OrderOut]:
    stmt = (
        select(Order)
        .join(Store, Order.store_id == Store.id)
        .where(Store.owner_id == current_user.id)
        .order_by(Order.created_at.desc())
    )
    if store_id:
        stmt = stmt.where(Order.store_id == store_id)
    if order_status:
        stmt = stmt.where(Order.status == order_status)

    res = await db.execute(stmt)
    return [OrderOut.model_validate(o) for o in res.scalars().all()]


@router.patch("/orders/{order_id}", response_model=OrderOut)
async def update_order_status(
    order_id: str,
    data: OrderStatusUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> OrderOut:
    stmt = (
        select(Order)
        .join(Store, Order.store_id == Store.id)
        .where(Order.id == order_id, Store.owner_id == current_user.id)
    )
    res = await db.execute(stmt)
    order = res.scalar_one_or_none()
    if not order:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pedido no encontrado.")

    order.status = data.status
    if data.payment_reference is not None:
        order.payment_reference = data.payment_reference

    if data.status in ("paid", "fulfilled"):
        pay_res = await db.execute(select(Payment).where(Payment.order_id == order.id))
        for pay in pay_res.scalars().all():
            pay.status = "approved"
            if data.payment_reference:
                pay.external_reference = data.payment_reference

    order.updated_at = datetime.now(timezone.utc)
    await db.commit()
    await db.refresh(order)
    return OrderOut.model_validate(order)


@router.get("/analytics/dashboard", response_model=DashboardMetricsOut)
async def get_dashboard_metrics(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> DashboardMetricsOut:
    stores_res = await db.execute(select(Store.id).where(Store.owner_id == current_user.id))
    store_ids = [row[0] for row in stores_res.all()]

    if not store_ids:
        return DashboardMetricsOut(
            total_stores=0,
            total_pages=0,
            published_pages=0,
            total_views=0,
            whatsapp_clicks=0,
            mercadopago_clicks=0,
            total_orders=0,
            total_revenue=0.0,
            conversion_rate=0.0,
        )

    total_pages = int(
        (
            await db.execute(
                select(func.count(LandingPage.id)).where(LandingPage.store_id.in_(store_ids))
            )
        ).scalar()
        or 0
    )
    published_pages = int(
        (
            await db.execute(
                select(func.count(LandingPage.id)).where(
                    LandingPage.store_id.in_(store_ids),
                    LandingPage.status == "published",
                )
            )
        ).scalar()
        or 0
    )

    async def count_event(ev_type: str) -> int:
        val = (
            await db.execute(
                select(func.count(AnalyticsEvent.id)).where(
                    AnalyticsEvent.store_id.in_(store_ids),
                    AnalyticsEvent.event_type == ev_type,
                )
            )
        ).scalar()
        return int(val or 0)

    total_views = await count_event("page_view")
    wa_clicks = await count_event("cta_whatsapp_click")
    mp_clicks = await count_event("cta_mercadopago_click")

    total_orders = int(
        (
            await db.execute(
                select(func.count(Order.id)).where(Order.store_id.in_(store_ids))
            )
        ).scalar()
        or 0
    )
    total_revenue = float(
        (
            await db.execute(
                select(func.coalesce(func.sum(Order.total_amount), 0.0)).where(
                    Order.store_id.in_(store_ids),
                    Order.status != "cancelled",
                )
            )
        ).scalar()
        or 0.0
    )

    conv_rate = round((total_orders / total_views) * 100, 2) if total_views > 0 else 0.0

    return DashboardMetricsOut(
        total_stores=len(store_ids),
        total_pages=total_pages,
        published_pages=published_pages,
        total_views=total_views,
        whatsapp_clicks=wa_clicks,
        mercadopago_clicks=mp_clicks,
        total_orders=total_orders,
        total_revenue=round(total_revenue, 2),
        conversion_rate=conv_rate,
    )
