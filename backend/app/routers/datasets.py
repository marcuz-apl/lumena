from pathlib import Path
import uuid

from fastapi import APIRouter, Depends, File, HTTPException, Request, UploadFile
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import Dataset, User, Visualization
from app.db.session import get_db
from app.schemas import DatasetUploadResponse, DataTableOut, UserDatasetOut
from app.services.auth_service import get_optional_user, require_user
from app.services.dataset_service import (
    DatasetValidationError,
    load_dataset_file,
    parse_dataset_bytes,
    read_upload_bounded,
    sanitize_extension,
)
from app.services.quota_service import ensure_storage_quota, get_quota_summary

router = APIRouter(prefix="/api/v1", tags=["datasets"])


def _to_user_dataset_out(ds: Dataset, reference_count: int) -> UserDatasetOut:
    return UserDatasetOut(
        id=ds.id,
        slug=ds.slug,
        title=ds.title,
        description=ds.description,
        sourceName=ds.source_name,
        sourceUrl=ds.source_url,
        fileFormat=ds.file_format,
        byteSize=ds.byte_size,
        rowCount=ds.row_count,
        columnSummary=ds.column_summary_json or [],
        visibility=ds.visibility,
        referenceCount=reference_count,
        createdAt=ds.created_at,
    )


def _resolve_safe_dataset_path(datasets_root: Path, relative_path: str) -> Path:
    root = datasets_root.resolve()
    target = (root / relative_path).resolve()
    try:
        target.relative_to(root)
    except ValueError as exc:
        raise DatasetValidationError("Invalid dataset file path.", 400) from exc
    return target


@router.get("/datasets/mine", response_model=list[UserDatasetOut])
async def list_my_datasets(
    user: User = Depends(require_user),
    db: AsyncSession = Depends(get_db),
) -> list[UserDatasetOut]:
    datasets = (
        await db.execute(
            select(Dataset)
            .where(Dataset.owner_id == user.id)
            .order_by(Dataset.created_at.desc())
        )
    ).scalars().all()

    if not datasets:
        return []

    dataset_ids = [ds.id for ds in datasets]
    ref_rows = (
        await db.execute(
            select(Visualization.dataset_id, func.count(Visualization.id))
            .where(Visualization.dataset_id.in_(dataset_ids))
            .group_by(Visualization.dataset_id)
        )
    ).all()
    ref_counts = {ds_id: count for ds_id, count in ref_rows}

    return [_to_user_dataset_out(ds, ref_counts.get(ds.id, 0)) for ds in datasets]


@router.post("/datasets/upload", response_model=DatasetUploadResponse, status_code=201)
async def upload_dataset(
    request: Request,
    file: UploadFile = File(...),
    user: User = Depends(require_user),
    db: AsyncSession = Depends(get_db),
) -> DatasetUploadResponse:
    settings = request.app.state.settings
    try:
        fmt = sanitize_extension(file.filename)
        remaining = max(0, settings.max_user_storage_bytes - user.storage_used_bytes)
        stream_limit = min(settings.max_user_upload_bytes, remaining)
        try:
            raw = await read_upload_bounded(file, stream_limit)
        except DatasetValidationError as exc:
            if exc.status_code == 413 and remaining < settings.max_user_upload_bytes:
                await ensure_storage_quota(db, user, settings, remaining + 1)
            raise
        await ensure_storage_quota(db, user, settings, len(raw))
        parsed = parse_dataset_bytes(raw, fmt)
    except DatasetValidationError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc
    finally:
        await file.close()

    dataset_id = str(uuid.uuid4())
    rel_path = f"users/{user.id}/{dataset_id}.{fmt}"
    try:
        target = _resolve_safe_dataset_path(settings.datasets_path, rel_path)
    except DatasetValidationError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc

    target.parent.mkdir(parents=True, exist_ok=True)
    title = Path(file.filename).stem if file.filename else "Untitled Dataset"
    byte_size = len(raw)

    ds = Dataset(
        id=dataset_id,
        slug=None,
        title=title[:200],
        description=None,
        source_name=None,
        source_url=None,
        file_path=rel_path,
        file_format=fmt,
        byte_size=byte_size,
        row_count=len(parsed["rows"]),
        column_summary_json=parsed["columns"],
        visibility="private",
        owner_id=user.id,
    )

    try:
        target.write_bytes(raw)
        db.add(ds)
        user.storage_used_bytes += byte_size
        await db.commit()
        await db.refresh(ds)
        await db.refresh(user)
    except Exception:
        await db.rollback()
        target.unlink(missing_ok=True)
        raise

    quota = await get_quota_summary(db, user, settings)
    return DatasetUploadResponse(
        dataset=_to_user_dataset_out(ds, 0),
        table=DataTableOut(**parsed),
        quota=quota,
    )


@router.get("/datasets/{dataset_id}/data", response_model=DataTableOut)
async def get_dataset_data(
    dataset_id: str,
    request: Request,
    user: User | None = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
) -> DataTableOut:
    ds = (await db.execute(select(Dataset).where(Dataset.id == dataset_id))).scalar_one_or_none()
    if ds is None:
        raise HTTPException(status_code=404, detail="Dataset not found.")

    allowed = ds.visibility == "curated" or (user is not None and ds.owner_id == user.id)
    if not allowed:
        public_viz = (
            await db.execute(
                select(Visualization.id)
                .where(
                    Visualization.dataset_id == ds.id,
                    or_(
                        Visualization.visibility.in_(("public", "unlisted")),
                        Visualization.is_curated.is_(True),
                    ),
                )
                .limit(1)
            )
        ).scalar_one_or_none()
        allowed = public_viz is not None

    if not allowed:
        raise HTTPException(status_code=404, detail="Dataset not found.")

    try:
        parsed = load_dataset_file(request.app.state.settings.datasets_path, ds.file_path, ds.file_format)
    except DatasetValidationError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc
    return DataTableOut(**parsed)


@router.delete("/datasets/{dataset_id}")
async def delete_dataset(
    dataset_id: str,
    request: Request,
    user: User = Depends(require_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, str | bool]:
    ds = (
        await db.execute(
            select(Dataset).where(Dataset.id == dataset_id, Dataset.owner_id == user.id)
        )
    ).scalar_one_or_none()
    if ds is None:
        raise HTTPException(status_code=404, detail="Dataset not found.")

    ref_count = (
        await db.execute(
            select(func.count()).select_from(Visualization).where(Visualization.dataset_id == ds.id)
        )
    ).scalar_one()
    if ref_count > 0:
        raise HTTPException(
            status_code=409,
            detail=f"Dataset is still referenced by {ref_count} visualization(s). Delete or update them first.",
        )

    settings = request.app.state.settings
    try:
        target = _resolve_safe_dataset_path(settings.datasets_path, ds.file_path)
    except DatasetValidationError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc

    byte_size = ds.byte_size
    target.unlink(missing_ok=True)
    await db.delete(ds)
    user.storage_used_bytes = max(0, user.storage_used_bytes - byte_size)
    await db.commit()
    return {"deleted": True, "id": dataset_id}


@router.post("/datasets/parse", response_model=DataTableOut)
async def parse_uploaded_dataset(
    request: Request,
    file: UploadFile = File(...),
    user: User | None = Depends(get_optional_user),
) -> DataTableOut:
    settings = request.app.state.settings
    max_bytes = settings.max_user_upload_bytes if user is not None else settings.max_guest_upload_bytes
    try:
        fmt = sanitize_extension(file.filename)
        raw = await read_upload_bounded(file, max_bytes)
        parsed = parse_dataset_bytes(raw, fmt)
    except DatasetValidationError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc
    finally:
        await file.close()
    return DataTableOut(**parsed)
