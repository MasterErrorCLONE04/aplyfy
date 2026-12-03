from contextlib import asynccontextmanager
from pathlib import Path
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse

from backend.config import get_settings
from backend.database import init_db
from backend.routers import auth, jobs, mercadopago, orders, pages, public, stores

settings = get_settings()


@asynccontextmanager
async def lifespan(_: FastAPI):
    await init_db()
    yield


app = FastAPI(
    title=settings.APP_NAME,
    version="0.1.0",
    description="SaaS de microtiendas generadas con IA a partir de enlaces de marketplaces.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_origin_regex=r"https?://(localhost|127\.0\.0\.1)(:\d+)?",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health", tags=["Sistema"])
async def healthcheck() -> dict:
    return {
        "status": "ok",
        "service": settings.APP_NAME,
        "ai_provider_mode": settings.AI_PROVIDER,
    }


@app.get(f"{settings.API_V1_PREFIX}/uploads/{{filename}}", tags=["Archivos"])
async def serve_uploaded_image(filename: str) -> FileResponse:
    safe_name = Path(filename).name
    target = Path(settings.STORAGE_DIR) / "uploads" / safe_name
    if not target.is_file():
        raise HTTPException(status_code=404, detail="Archivo no encontrado.")
    return FileResponse(target)


app.include_router(auth.router, prefix=settings.API_V1_PREFIX)
app.include_router(stores.router, prefix=settings.API_V1_PREFIX)
app.include_router(jobs.router, prefix=settings.API_V1_PREFIX)
app.include_router(pages.router, prefix=settings.API_V1_PREFIX)
app.include_router(orders.router, prefix=settings.API_V1_PREFIX)
app.include_router(public.router, prefix=settings.API_V1_PREFIX)
app.include_router(mercadopago.router, prefix=settings.API_V1_PREFIX)
