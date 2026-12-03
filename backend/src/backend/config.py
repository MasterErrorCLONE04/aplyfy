from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    APP_NAME: str = "Aplyfy AI Microstores API"
    APP_ENV: str = "development"
    API_V1_PREFIX: str = "/api/v1"

    DATABASE_URL: str = "postgresql+asyncpg://aplyfy:aplyfy_secret@localhost:5432/aplyfy"
    REDIS_URL: str = "redis://localhost:6379/0"

    JWT_SECRET: str = "aplyfy-dev-secret-change-in-production-2026"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24 * 7  # 7 days

    # AI Provider configuration: auto | openrouter | gemini | openai | demo
    AI_PROVIDER: str = "auto"
    OPENROUTER_API_KEY: str = ""
    OPENROUTER_MODEL: str = "openrouter/free"
    OPENROUTER_IMAGE_MODEL: str = "google/gemini-2.5-flash-image"
    OPENROUTER_API_URL: str = "https://openrouter.ai/api/v1"
    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-2.5-flash"
    GEMINI_IMAGE_MODEL: str = "gemini-2.5-flash-image"
    OPENAI_API_KEY: str = ""
    OPENAI_MODEL: str = "gpt-4o-mini"
    ENABLE_AUTO_STUDIO_PHOTOS: bool = True

    # Optional remote Playwright browser endpoint (Docker service)
    PLAYWRIGHT_WS_ENDPOINT: str = ""
    ENABLE_PLAYWRIGHT_FALLBACK: bool = True

    # Async worker mode: when False or Redis unavailable, falls back to FastAPI background task seamlessly
    USE_CELERY_WORKER: bool = False

    CORS_ORIGINS: list[str] = [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://frontend:3000",
    ]

    STORAGE_DIR: str = "./storage"

    # Mercado Pago (OAuth + Checkout Pro)
    PUBLIC_FRONTEND_URL: str = "http://localhost:3000"
    MERCADOPAGO_ACCESS_TOKEN: str = ""
    NEXT_PUBLIC_MERCADOPAGO_APP_ID: str = ""
    MERCADOPAGO_CLIENT_SECRET: str = ""
    MERCADOPAGO_REDIRECT_URI: str = "http://localhost:3000/dashboard/tiendas"

    model_config = SettingsConfigDict(
        env_file=(".env", "../.env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )


@lru_cache
def get_settings() -> Settings:
    return Settings()
