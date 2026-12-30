from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import Story, Visualization
from app.db.session import get_db
from app.routers.stories import serialize_story_detail
from app.routers.visualizations import serialize_viz_detail
from app.schemas import StoryDetailOut, VisualizationDetailOut

router = APIRouter(prefix="/api/v1", tags=["embed"])


@router.get("/embed/story/{slug}", response_model=StoryDetailOut)
async def get_embed_story(
    slug: str,
    db: AsyncSession = Depends(get_db),
) -> StoryDetailOut:
    story = (
        await db.execute(select(Story).where(Story.slug == slug))
    ).scalar_one_or_none()
    if (
        story is None
        or story.visibility not in ("public", "unlisted")
        or not story.allow_embed
    ):
        raise HTTPException(status_code=404, detail="Story embed not found.")

    await db.execute(
        update(Story)
        .where(Story.id == story.id)
        .values(view_count=Story.view_count + 1)
    )
    await db.commit()
    await db.refresh(story)

    return await serialize_story_detail(db, story, None)


@router.get("/embed/{slug}", response_model=VisualizationDetailOut)
async def get_embed_visualization(
    slug: str,
    db: AsyncSession = Depends(get_db),
) -> VisualizationDetailOut:
    viz = (
        await db.execute(select(Visualization).where(Visualization.slug == slug))
    ).scalar_one_or_none()
    if (
        viz is None
        or (not viz.is_curated and viz.visibility not in ("public", "unlisted"))
        or not viz.allow_embed
    ):
        raise HTTPException(status_code=404, detail="Visualization embed not found.")

    await db.execute(
        update(Visualization)
        .where(Visualization.id == viz.id)
        .values(view_count=Visualization.view_count + 1)
    )
    await db.commit()
    await db.refresh(viz)

    return await serialize_viz_detail(db, viz, None)
