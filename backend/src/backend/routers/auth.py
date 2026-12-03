from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.database import get_db
from backend.models import Store, StoreIntegration, User
from backend.schemas import AuthResponse, UserLogin, UserOut, UserRegister
from backend.security import create_access_token, get_current_user, hash_password, verify_password
from backend.utils import slugify

router = APIRouter(prefix="/auth", tags=["Autenticación"])


@router.post("/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
async def register(data: UserRegister, db: AsyncSession = Depends(get_db)) -> AuthResponse:
    existing = await db.execute(select(User).where(User.email == data.email.lower()))
    if existing.scalar_one_or_none():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Ya existe una cuenta registrada con ese correo electrónico.",
        )

    user = User(
        email=data.email.lower(),
        hashed_password=hash_password(data.password),
        full_name=data.full_name.strip(),
        phone=data.phone,
        plan="free",
    )
    db.add(user)
    await db.flush()

    # Create default first store automatically so seller can start importing immediately
    default_store_name = (data.store_name or f"Tienda de {data.full_name.split()[0]}").strip()
    base_slug = slugify(default_store_name)
    slug_candidate = base_slug
    counter = 1
    while (await db.execute(select(Store).where(Store.slug == slug_candidate))).scalar_one_or_none():
        counter += 1
        slug_candidate = f"{base_slug}-{counter}"

    store = Store(
        owner_id=user.id,
        name=default_store_name,
        slug=slug_candidate,
        description="Microtienda oficial impulsada por IA",
        whatsapp_number=data.phone,
        currency="USD",
    )
    db.add(store)
    await db.flush()

    if data.phone:
        db.add(
            StoreIntegration(
                store_id=store.id,
                provider="whatsapp",
                connection_mode="wa_me",
                status="connected",
                public_config={"whatsapp_number": data.phone},
            )
        )

    await db.commit()
    await db.refresh(user)

    token = create_access_token(user.id, user.email)
    return AuthResponse(access_token=token, user=UserOut.model_validate(user))


@router.post("/login", response_model=AuthResponse)
async def login(data: UserLogin, db: AsyncSession = Depends(get_db)) -> AuthResponse:
    result = await db.execute(select(User).where(User.email == data.email.lower()))
    user = result.scalar_one_or_none()
    if not user or not verify_password(data.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Correo o contraseña incorrectos.",
        )

    token = create_access_token(user.id, user.email)
    return AuthResponse(access_token=token, user=UserOut.model_validate(user))


@router.get("/me", response_model=UserOut)
async def get_me(current_user: User = Depends(get_current_user)) -> UserOut:
    return UserOut.model_validate(current_user)
