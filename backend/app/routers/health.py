from fastapi import APIRouter, Request

from app.schemas import HealthResponse

router = APIRouter(prefix="/api/v1", tags=["health"])


@router.get("/health", response_model=HealthResponse)
async def health_check(request: Request) -> HealthResponse:
    settings = request.app.state.settings
    return HealthResponse(
        status="ok",
        brandName=settings.lumena_brand_name,
        version=settings.app_version,
        dbDialect=settings.db_dialect,
        maxGuestUploadMb=settings.max_guest_upload_mb,
        maxUserUploadMb=settings.max_user_upload_mb,
    )
