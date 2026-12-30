from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import Settings
from app.db.models import Story, User, Visualization
from app.schemas import QuotaSummaryOut


class QuotaExceededError(Exception):
    def __init__(self, status_code: int, detail: str, quota: QuotaSummaryOut) -> None:
        super().__init__(detail)
        self.status_code = status_code
        self.detail = detail
        self.quota = quota


async def get_quota_summary(
    db: AsyncSession,
    user: User,
    settings: Settings,
) -> QuotaSummaryOut:
    viz_count = (
        await db.execute(
            select(func.count()).select_from(Visualization).where(Visualization.owner_id == user.id)
        )
    ).scalar_one()
    story_count = (
        await db.execute(
            select(func.count()).select_from(Story).where(Story.owner_id == user.id)
        )
    ).scalar_one()

    return QuotaSummaryOut(
        maxFileBytes=settings.max_user_upload_bytes,
        storageUsedBytes=user.storage_used_bytes,
        maxStorageBytes=settings.max_user_storage_bytes,
        visualizationsUsed=viz_count,
        maxVisualizations=settings.max_user_visualizations,
        storiesUsed=story_count,
        maxStories=settings.max_user_stories,
    )


def _format_mb(num_bytes: int) -> str:
    mb = num_bytes / (1024 * 1024)
    return f"{mb:.1f}" if mb < 10 and mb % 1 else f"{int(round(mb))}"


async def ensure_storage_quota(
    db: AsyncSession,
    user: User,
    settings: Settings,
    incoming_bytes: int,
) -> QuotaSummaryOut:
    quota = await get_quota_summary(db, user, settings)
    if user.storage_used_bytes + incoming_bytes > settings.max_user_storage_bytes:
        used_mb = _format_mb(user.storage_used_bytes)
        max_mb = _format_mb(settings.max_user_storage_bytes)
        raise QuotaExceededError(
            status_code=413,
            detail=f"Storage quota exceeded ({used_mb} / {max_mb} MB). Delete unused datasets in My Library.",
            quota=quota,
        )
    return quota


async def ensure_visualization_quota(
    db: AsyncSession,
    user: User,
    settings: Settings,
) -> QuotaSummaryOut:
    quota = await get_quota_summary(db, user, settings)
    if quota.visualizationsUsed >= settings.max_user_visualizations:
        raise QuotaExceededError(
            status_code=409,
            detail=f"Visualization quota exceeded ({quota.visualizationsUsed} / {settings.max_user_visualizations}).",
            quota=quota,
        )
    return quota


async def ensure_story_quota(
    db: AsyncSession,
    user: User,
    settings: Settings,
) -> QuotaSummaryOut:
    quota = await get_quota_summary(db, user, settings)
    if quota.storiesUsed >= settings.max_user_stories:
        raise QuotaExceededError(
            status_code=409,
            detail=f"Data Story quota exceeded ({quota.storiesUsed} / {settings.max_user_stories}).",
            quota=quota,
        )
    return quota
