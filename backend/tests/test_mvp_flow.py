import asyncio
import os
import pytest
from httpx import ASGITransport, AsyncClient

os.environ["DATABASE_URL"] = "sqlite+aiosqlite:///./test_aplyfy.db"
os.environ["USE_CELERY_WORKER"] = "false"
os.environ["ENABLE_PLAYWRIGHT_FALLBACK"] = "false"
os.environ["AI_PROVIDER"] = "demo"

from backend.config import get_settings

get_settings.cache_clear()

from backend.database import Base, engine
from backend.main import app


@pytest.fixture(autouse=True)
async def setup_test_db():
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
        await conn.run_sync(Base.metadata.create_all)
    yield
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)


@pytest.mark.asyncio
async def test_full_saas_mvp_flow():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # 1. Healthcheck
        health = await client.get("/health")
        assert health.status_code == 200
        assert health.json()["status"] == "ok"

        # 2. Register seller + auto-create first store
        reg = await client.post(
            "/api/v1/auth/register",
            json={
                "email": "vendedor@aplyfy.com",
                "password": "password123",
                "full_name": "Carlos Mendoza",
                "phone": "+525512345678",
                "store_name": "Nova Gadget Store",
            },
        )
        assert reg.status_code == 201
        token = reg.json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}

        # 3. Verify store & configure Mercado Pago payment link
        stores_res = await client.get("/api/v1/stores", headers=headers)
        assert stores_res.status_code == 200
        stores = stores_res.json()
        assert len(stores) == 1
        store_id = stores[0]["id"]
        store_slug = stores[0]["slug"]
        assert store_slug == "nova-gadget-store"

        mp_res = await client.put(
            f"/api/v1/stores/{store_id}/integrations",
            headers=headers,
            json={
                "provider": "mercadopago",
                "connection_mode": "payment_link",
                "public_config": {"payment_link": "https://mpago.la/2demoLink"},
            },
        )
        assert mp_res.status_code == 200

        # 4. Import AliExpress URL & run 6-agent pipeline
        imp = await client.post(
            "/api/v1/jobs/import",
            headers=headers,
            json={
                "store_id": store_id,
                "source_url": "https://es.aliexpress.com/item/100500998877-audifonos-inalambricos-anc-pro-max.html",
                "target_sale_price": 49.90,
                "tone": "persuasivo_moderno",
            },
        )
        assert imp.status_code == 202
        job_id = imp.json()["id"]

        # Wait briefly for background asyncio pipeline task to finish
        for _ in range(30):
            job_poll = await client.get(f"/api/v1/jobs/{job_id}", headers=headers)
            job_data = job_poll.json()
            if job_data["status"] in ("completed", "failed"):
                break
            await asyncio.sleep(0.1)

        assert job_data["status"] == "completed"
        assert len(job_data["steps_log"]) == 6
        page_id = job_data["landing_page_id"]
        assert page_id is not None

        # 5. Fetch generated landing page & publish via visual block editor API
        page_detail = await client.get(f"/api/v1/pages/{page_id}", headers=headers)
        assert page_detail.status_code == 200
        pdata = page_detail.json()
        assert len(pdata["sections"]) == 8
        product_slug = pdata["slug"]

        pub = await client.post(f"/api/v1/pages/{page_id}/publish?publish=true", headers=headers)
        assert pub.status_code == 200
        assert pub.json()["status"] == "published"

        # 6. Public storefront render + analytics + checkout
        pub_view = await client.get(f"/api/v1/public/tienda/{store_slug}/{product_slug}")
        assert pub_view.status_code == 200
        assert pub_view.json()["product"]["sale_price"] == 49.90

        await client.post(
            f"/api/v1/public/tienda/{store_slug}/{product_slug}/events",
            json={"event_type": "page_view"},
        )
        await client.post(
            f"/api/v1/public/tienda/{store_slug}/{product_slug}/events",
            json={"event_type": "cta_whatsapp_click"},
        )

        checkout = await client.post(
            f"/api/v1/public/tienda/{store_slug}/{product_slug}/checkout",
            json={
                "buyer_name": "Laura Gómez",
                "buyer_phone": "+525598765432",
                "shipping_city": "CDMX",
                "shipping_address": "Av. Reforma 222",
                "variant_selected": "Clásico / Único",
                "quantity": 2,
                "checkout_channel": "whatsapp",
            },
        )
        assert checkout.status_code == 201
        cdata = checkout.json()
        assert cdata["order"]["total_amount"] == 99.80
        assert "wa.me/525512345678" in cdata["whatsapp_url"]
        assert cdata["mercadopago_url"] == "https://mpago.la/2demoLink"

        # 7. Dashboard analytics & seller order management
        metrics = await client.get("/api/v1/analytics/dashboard", headers=headers)
        assert metrics.status_code == 200
        mdata = metrics.json()
        assert mdata["total_orders"] == 1
        assert mdata["total_views"] == 1
        assert mdata["total_revenue"] == 99.80
