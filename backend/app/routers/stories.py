import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy import delete, func, select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.db.models import Story, StorySlide, User, Visualization
from app.db.session import get_db
from app.routers.visualizations import can_view_visualization, serialize_viz_detail
from app.schemas import (
    StoryCreateRequest,
    StoryDetailOut,
    StorySlideOut,
    StorySlidesReplaceRequest,
    StorySummaryOut,
    StoryUpdateRequest,
)
from app.services.auth_service import get_optional_user, require_user
from app.services.quota_service import ensure_story_quota
from app.services.slug_service import make_unique_slug

router = APIRouter(prefix="/api/v1", tags=["stories"])


def can_view_story(story: Story, user: User | None) -> bool:
    if story.visibility in ("public", "unlisted"):
        return True
    if user is not None and story.owner_id == user.id:
        return True
    return False


async def serialize_story_detail(
    db: AsyncSession,
    story: Story,
    user: User | None,
) -> StoryDetailOut:
    slides_rows = (
        await db.execute(
            select(StorySlide)
            .options(selectinload(StorySlide.visualization))
            .where(StorySlide.story_id == story.id)
            .order_by(StorySlide.sort_order.asc())
        )
    ).scalars().all()

    slides_out: list[StorySlideOut] = []
    for slide in slides_rows:
        viz = slide.visualization
        if viz is None or not can_view_visualization(viz, user):
            slides_out.append(
                StorySlideOut(
                    id=slide.id,
                    sortOrder=slide.sort_order,
                    visualizationId=slide.visualization_id,
                    headline=slide.headline,
                    caption=slide.caption,
                    timelineT=slide.timeline_t,
                    autoplay=slide.autoplay,
                    configOverrides=slide.config_overrides_json or {},
                    inaccessible=True,
                    visualization=None,
                )
            )
        else:
            viz_detail = await serialize_viz_detail(db, viz, user)
            slides_out.append(
                StorySlideOut(
                    id=slide.id,
                    sortOrder=slide.sort_order,
                    visualizationId=slide.visualization_id,
                    headline=slide.headline,
                    caption=slide.caption,
                    timelineT=slide.timeline_t,
                    autoplay=slide.autoplay,
                    configOverrides=slide.config_overrides_json or {},
                    inaccessible=False,
                    visualization=viz_detail,
                )
            )

    return StoryDetailOut(
        id=story.id,
        slug=story.slug,
        title=story.title,
        description=story.description,
        visibility=story.visibility,
        allowEmbed=story.allow_embed,
        ownerId=story.owner_id,
        viewCount=story.view_count,
        isOwner=bool(user is not None and story.owner_id == user.id),
        createdAt=story.created_at,
        updatedAt=story.updated_at,
        slides=slides_out,
    )


async def _serialize_story_summaries(
    db: AsyncSession,
    stories: list[Story],
) -> list[StorySummaryOut]:
    if not stories:
        return []
    story_ids = [s.id for s in stories]
    counts_rows = (
        await db.execute(
            select(StorySlide.story_id, func.count(StorySlide.id))
            .where(StorySlide.story_id.in_(story_ids))
            .group_by(StorySlide.story_id)
        )
    ).all()
    counts = {story_id: count for story_id, count in counts_rows}

    return [
        StorySummaryOut(
            id=s.id,
            slug=s.slug,
            title=s.title,
            description=s.description,
            visibility=s.visibility,
            allowEmbed=s.allow_embed,
            ownerId=s.owner_id,
            viewCount=s.view_count,
            slideCount=counts.get(s.id, 0),
            createdAt=s.created_at,
            updatedAt=s.updated_at,
        )
        for s in stories
    ]


@router.get("/stories/public", response_model=list[StorySummaryOut])
async def list_public_stories(
    limit: int | None = Query(default=None, ge=0, le=100),
    db: AsyncSession = Depends(get_db),
) -> list[StorySummaryOut]:
    stmt = (
        select(Story)
        .where(Story.visibility == "public")
        .order_by(Story.updated_at.desc(), Story.created_at.desc())
    )
    if limit is not None:
        stmt = stmt.limit(limit)
    stories = (await db.execute(stmt)).scalars().all()
    return await _serialize_story_summaries(db, list(stories))


@router.get("/stories/mine", response_model=list[StorySummaryOut])
async def list_my_stories(
    user: User = Depends(require_user),
    db: AsyncSession = Depends(get_db),
) -> list[StorySummaryOut]:
    stories = (
        await db.execute(
            select(Story)
            .where(Story.owner_id == user.id)
            .order_by(Story.updated_at.desc(), Story.created_at.desc())
        )
    ).scalars().all()
    return await _serialize_story_summaries(db, list(stories))


@router.post("/stories", response_model=StoryDetailOut, status_code=201)
async def create_story(
    payload: StoryCreateRequest,
    request: Request,
    user: User = Depends(require_user),
    db: AsyncSession = Depends(get_db),
) -> StoryDetailOut:
    settings = request.app.state.settings
    await ensure_story_quota(db, user, settings)

    story = Story(
        id=str(uuid.uuid4()),
        slug=make_unique_slug(payload.title),
        title=payload.title.strip(),
        description=payload.description,
        visibility=payload.visibility,
        allow_embed=payload.allowEmbed,
        owner_id=user.id,
        view_count=0,
    )
    db.add(story)
    await db.commit()
    await db.refresh(story)
    return await serialize_story_detail(db, story, user)


@router.get("/stories/{slug}", response_model=StoryDetailOut)
async def get_story(
    slug: str,
    user: User | None = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
) -> StoryDetailOut:
    story = (
        await db.execute(select(Story).where(Story.slug == slug))
    ).scalar_one_or_none()
    if story is None or not can_view_story(story, user):
        raise HTTPException(status_code=404, detail="Story not found.")

    is_owner = user is not None and story.owner_id == user.id
    if not is_owner:
        await db.execute(
            update(Story)
            .where(Story.id == story.id)
            .values(view_count=Story.view_count + 1)
        )
        await db.commit()
        await db.refresh(story)

    return await serialize_story_detail(db, story, user)


@router.patch("/stories/{slug}", response_model=StoryDetailOut)
async def update_story(
    slug: str,
    payload: StoryUpdateRequest,
    user: User = Depends(require_user),
    db: AsyncSession = Depends(get_db),
) -> StoryDetailOut:
    story = (
        await db.execute(select(Story).where(Story.slug == slug))
    ).scalar_one_or_none()
    if story is None or story.owner_id != user.id:
        raise HTTPException(status_code=404, detail="Story not found.")

    fields = payload.model_fields_set
    if "title" in fields and payload.title is not None:
        story.title = payload.title.strip()
    if "description" in fields:
        story.description = payload.description
    if "visibility" in fields and payload.visibility is not None:
        story.visibility = payload.visibility
    if "allowEmbed" in fields and payload.allowEmbed is not None:
        story.allow_embed = payload.allowEmbed

    await db.commit()
    await db.refresh(story)
    return await serialize_story_detail(db, story, user)


@router.delete("/stories/{slug}")
async def delete_story(
    slug: str,
    user: User = Depends(require_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, bool | str]:
    story = (
        await db.execute(select(Story).where(Story.slug == slug))
    ).scalar_one_or_none()
    if story is None or story.owner_id != user.id:
        raise HTTPException(status_code=404, detail="Story not found.")

    await db.delete(story)
    await db.commit()
    return {"deleted": True, "slug": slug}


@router.put("/stories/{slug}/slides", response_model=StoryDetailOut)
async def replace_story_slides(
    slug: str,
    payload: StorySlidesReplaceRequest,
    user: User = Depends(require_user),
    db: AsyncSession = Depends(get_db),
) -> StoryDetailOut:
    story = (
        await db.execute(select(Story).where(Story.slug == slug))
    ).scalar_one_or_none()
    if story is None or story.owner_id != user.id:
        raise HTTPException(status_code=404, detail="Story not found.")

    if payload.slides:
        viz_ids = list({s.visualizationId for s in payload.slides})
        viz_rows = (
            await db.execute(select(Visualization).where(Visualization.id.in_(viz_ids)))
        ).scalars().all()
        viz_by_id = {v.id: v for v in viz_rows}
        for s in payload.slides:
            viz = viz_by_id.get(s.visualizationId)
            if viz is None or not can_view_visualization(viz, user):
                raise HTTPException(status_code=404, detail="Visualization not found.")

    await db.execute(delete(StorySlide).where(StorySlide.story_id == story.id))
    for idx, item in enumerate(payload.slides):
        clamped_t = max(0.0, min(1.0, float(item.timelineT)))
        db.add(
            StorySlide(
                id=str(uuid.uuid4()),
                story_id=story.id,
                visualization_id=item.visualizationId,
                sort_order=idx,
                headline=item.headline.strip(),
                caption=item.caption,
                timeline_t=clamped_t,
                autoplay=item.autoplay,
                config_overrides_json=dict(item.configOverrides or {}),
            )
        )

    await db.commit()
    await db.refresh(story)
    return await serialize_story_detail(db, story, user)
