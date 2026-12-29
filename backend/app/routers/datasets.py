from fastapi import APIRouter, Depends, File, HTTPException, Request, UploadFile
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import Dataset
from app.db.session import get_db
from app.schemas import DataTableOut
from app.services.dataset_service import (
    DatasetValidationError,
    load_dataset_file,
    parse_dataset_bytes,
    read_upload_bounded,
    sanitize_extension,
)

router = APIRouter(prefix="/api/v1", tags=["datasets"])


@router.get("/datasets/{dataset_id}/data", response_model=DataTableOut)
async def get_dataset_data(
    dataset_id: str,
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> DataTableOut:
    ds = (await db.execute(select(Dataset).where(Dataset.id == dataset_id))).scalar_one_or_none()
    if ds is None:
        raise HTTPException(status_code=404, detail="Dataset not found.")
    try:
        parsed = load_dataset_file(request.app.state.settings.datasets_path, ds.file_path, ds.file_format)
    except DatasetValidationError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc
    return DataTableOut(**parsed)


@router.post("/datasets/parse", response_model=DataTableOut)
async def parse_uploaded_dataset(
    request: Request,
    file: UploadFile = File(...),
) -> DataTableOut:
    settings = request.app.state.settings
    try:
        fmt = sanitize_extension(file.filename)
        raw = await read_upload_bounded(file, settings.max_guest_upload_bytes)
        parsed = parse_dataset_bytes(raw, fmt)
    except DatasetValidationError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc
    finally:
        await file.close()
    return DataTableOut(**parsed)
