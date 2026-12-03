# Aplyfy · Plataforma de Microtiendas Generadas con IA (MVP)

SaaS completo para transformar enlaces de productos de **AliExpress, Temu, SHEIN o Mercado Libre** en páginas de venta editables por bloques y alojadas bajo URLs multi-tenant (`/tienda/{slug-tienda}/{producto-slug}`), con gestión de pedidos y checkout hacia **WhatsApp (`wa.me`)** y **Mercado Pago (Payment Links)**.

## Arquitectura y Stack

- **Frontend y Storefront Público (`frontend/`)**: Next.js (App Router), React, TypeScript, Tailwind CSS v4, `shadcn/ui`, `lucide-react` y `@xyflow/react` (visualización en vivo del pipeline de agentes).
- **Backend API (`backend/`)**: Python 3.13 + FastAPI, SQLAlchemy Async, Alembic, autenticación JWT con `bcrypt`.
- **Pipeline de 6 Agentes IA**:
  1. `extractor`: Normalización desde HTML/JSON-LD, fallback Playwright o entrada manual asistida.
  2. `researcher`: Perfil de categoría, nicho y comprador objetivo.
  3. `analyst`: Ángulos comerciales, dolores y objeciones.
  4. `copywriter`: Titulares, beneficios, FAQ y síntesis propia autorizada de valoraciones.
  5. `designer`: Estructura modular de 8 bloques visuales y paleta temática.
  6. `validator`: Verificación de cumplimiento comercial y derechos de contenido.
- **Proveedores IA soportados**: Google Gemini (`GEMINI_API_KEY`), OpenAI (`OPENAI_API_KEY`) y modo síntesis determinista de respaldo (`demo`) sin credenciales.
- **Infraestructura (`docker-compose.yml`)**: `frontend`, `api`, `worker` (Celery), `redis`, `postgres` y `browser` (Playwright aislado).

---

## Ejecución con Docker Compose (Recomendado)

1. Copia el archivo de variables de entorno:
   ```bash
   cp .env.example .env
   ```
   *(Opcional: agrega tu `GEMINI_API_KEY` u `OPENAI_API_KEY` en `.env`).*

2. Levantar todos los servicios:
   ```bash
   docker compose up --build -d
   ```

3. Consultar estado y logs:
   ```bash
   docker compose ps
   docker compose logs -f api worker frontend
   ```

4. Detener o reconstruir el entorno:
   ```bash
   docker compose down
   docker compose up --build --force-recreate -d
   ```

- **Aplicación Web y Storefront**: `http://localhost:3000`
- **Documentación OpenAPI / Swagger**: `http://localhost:8000/docs`
- **Healthcheck API**: `http://localhost:8000/health`

---

## Desarrollo Local sin Contenedores

### Backend (FastAPI + uv)
```bash
cd backend
python -m uv sync
# Para correr con SQLite local rápido en desarrollo:
# PowerShell:
$env:DATABASE_URL="sqlite+aiosqlite:///./aplyfy_dev.db"; $env:USE_CELERY_WORKER="false"; python -m uv run uvicorn backend.main:app --reload --port 8000
```

### Migraciones Alembic
```bash
cd backend
python -m uv run alembic upgrade head
```

### Pruebas Automatizadas (Pytest)
```bash
cd backend
python -m uv run pytest -v
```

### Frontend (Next.js)
```bash
cd frontend
npm install
npm run dev
```
