from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import Settings
from app.db.models import Story, User, Visualization
from app.schemas import QuotaSummaryOut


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
