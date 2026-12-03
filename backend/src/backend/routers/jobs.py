from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.database import get_db
from backend.models import AgentJob, Store, User
from backend.schemas import (
    AgentJobOut,
    BatchImportRequest,
    CollectionImportRequest,
    ImportUrlRequest,
)
from backend.security import get_current_user
from backend.services.extractor import detect_marketplace
from backend.worker import dispatch_collection_import_job, dispatch_import_job

router = APIRouter(prefix="/jobs", tags=["Importación y Agentes IA"])


@router.post("/import", response_model=AgentJobOut, status_code=status.HTTP_202_ACCEPTED)
async def create_import_job(
    data: ImportUrlRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> AgentJobOut:
    store_res = await db.execute(
        select(Store).where(Store.id == data.store_id, Store.owner_id == current_user.id)
    )
    store = store_res.scalar_one_or_none()
    if not store:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tienda no válida.")

    marketplace = detect_marketplace(data.source_url)
    job = AgentJob(
        user_id=current_user.id,
        store_id=store.id,
        source_url=data.source_url.strip(),
        marketplace=marketplace,
        status="queued",
        current_agent="extractor",
        progress=5,
        steps_log=[],
    )
    db.add(job)
    await db.commit()
    await db.refresh(job)

    manual_dict = data.manual_fallback.model_dump() if data.manual_fallback else None
    await dispatch_import_job(
        job_id=job.id,
        tone=data.tone,
        target_sale_price=data.target_sale_price,
        manual_fallback=manual_dict,
        layout_variant=data.layout_variant,
    )
    return AgentJobOut.model_validate(job)


@router.post("/import-batch", response_model=list[AgentJobOut], status_code=status.HTTP_202_ACCEPTED)
async def create_batch_import_jobs(
    data: BatchImportRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[AgentJobOut]:
    store_res = await db.execute(
        select(Store).where(Store.id == data.store_id, Store.owner_id == current_user.id)
    )
    store = store_res.scalar_one_or_none()
    if not store:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tienda no válida.")

    cleaned_urls: list[str] = []
    for raw in data.source_urls:
        u = raw.strip()
        if u.startswith(("http://", "https://")) and u not in cleaned_urls:
            cleaned_urls.append(u)

    if not cleaned_urls:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Ingresa al menos una URL válida (http:// o https://).",
        )

    created_jobs: list[AgentJob] = []
    for url in cleaned_urls[:15]:
        job = AgentJob(
            user_id=current_user.id,
            store_id=store.id,
            source_url=url,
            marketplace=detect_marketplace(url),
            status="queued",
            current_agent="extractor",
            progress=5,
            steps_log=[],
        )
        db.add(job)
        created_jobs.append(job)

    await db.commit()
    for job in created_jobs:
        await db.refresh(job)
        await dispatch_import_job(
            job_id=job.id,
            tone=data.tone,
            layout_variant=data.layout_variant,
            margin_percent=data.margin_percent,
        )

    return [AgentJobOut.model_validate(j) for j in created_jobs]


@router.post("/import-collection", response_model=AgentJobOut, status_code=status.HTTP_202_ACCEPTED)
async def create_collection_import_job(
    data: CollectionImportRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> AgentJobOut:
    """
    Imports multiple marketplace URLs into ONE single multi-product landing/store page.
    """
    store_res = await db.execute(
        select(Store).where(Store.id == data.store_id, Store.owner_id == current_user.id)
    )
    store = store_res.scalar_one_or_none()
    if not store:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tienda no válida.")

    cleaned_urls: list[str] = []
    for raw in data.source_urls:
        u = raw.strip()
        if u.startswith(("http://", "https://")) and u not in cleaned_urls:
            cleaned_urls.append(u)

    if not cleaned_urls:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Ingresa al menos una URL válida (http:// o https://).",
        )

    cleaned_urls = cleaned_urls[:15]
    job = AgentJob(
        user_id=current_user.id,
        store_id=store.id,
        source_url=cleaned_urls[0],
        marketplace=f"coleccion ({len(cleaned_urls)})",
        status="queued",
        current_agent="extractor",
        progress=5,
        steps_log=[],
    )
    db.add(job)
    await db.commit()
    await db.refresh(job)

    await dispatch_collection_import_job(
        job_id=job.id,
        source_urls=cleaned_urls,
        collection_title=data.collection_title,
        tone=data.tone,
        layout_variant=data.layout_variant,
        margin_percent=data.margin_percent,
    )
    return AgentJobOut.model_validate(job)


@router.get("", response_model=list[AgentJobOut])
async def list_jobs(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[AgentJobOut]:
    res = await db.execute(
        select(AgentJob)
        .where(AgentJob.user_id == current_user.id)
        .order_by(AgentJob.created_at.desc())
        .limit(25)
    )
    return [AgentJobOut.model_validate(j) for j in res.scalars().all()]


@router.get("/{job_id}", response_model=AgentJobOut)
async def get_job(
    job_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> AgentJobOut:
    res = await db.execute(
        select(AgentJob).where(AgentJob.id == job_id, AgentJob.user_id == current_user.id)
    )
    job = res.scalar_one_or_none()
    if not job:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Job no encontrado.")
    return AgentJobOut.model_validate(job)
