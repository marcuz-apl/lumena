import uuid

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import Dataset, StorySlide, Template, User, Visualization
from app.db.session import get_db
from app.routers.templates import serialize_template
from app.schemas import (
    DatasetOut,
    ForkedFromOut,
    VisualizationCreateRequest,
    VisualizationDetailOut,
    VisualizationOut,
    VisualizationSummaryOut,
    VisualizationUpdateRequest,
)
from app.services.auth_service import get_optional_user, require_user
from app.services.quota_service import ensure_visualization_quota
from app.services.slug_service import make_unique_slug

router = APIRouter(prefix="/api/v1", tags=["visualizations"])


def can_view_visualization(viz: Visualization, user: User | None) -> bool:
    if viz.is_curated:
        return True
    if viz.visibility in ("public", "unlisted"):
        return True
    if user is not None and viz.owner_id == user.id:
        return True
    return False


def serialize_viz_out(viz: Visualization) -> VisualizationOut:
    return VisualizationOut(
        id=viz.id,
        slug=viz.slug,
        title=viz.title,
        subtitle=viz.subtitle,
        templateSlug=viz.template_slug,
        datasetId=viz.dataset_id,
        columnMapping=viz.column_mapping_json or {},
        config=viz.config_json or {},
        thumbnailPath=viz.thumbnail_path,
        isCurated=viz.is_curated,
        isFeatured=viz.is_featured,
        viewCount=viz.view_count,
        visibility=viz.visibility,
        allowEmbed=viz.allow_embed,
        forkedFromId=viz.forked_from_id,
        ownerId=viz.owner_id,
        createdAt=viz.created_at,
        updatedAt=viz.updated_at,
    )


async def serialize_viz_detail(
    db: AsyncSession,
    viz: Visualization,
    user: User | None,
) -> VisualizationDetailOut:
    forked_from: ForkedFromOut | None = None
    if viz.forked_from_id:
        source = (
            await db.execute(
                select(Visualization.id, Visualization.slug, Visualization.title).where(
                    Visualization.id == viz.forked_from_id
                )
            )
        ).one_or_none()
        if source is not None:
            forked_from = ForkedFromOut(id=source[0], slug=source[1], title=source[2])

    return VisualizationDetailOut(
        visualization=serialize_viz_out(viz),
        dataset=DatasetOut(
            id=viz.dataset.id,
            slug=viz.dataset.slug,
            title=viz.dataset.title,
            description=viz.dataset.description,
            sourceName=viz.dataset.source_name,
            sourceUrl=viz.dataset.source_url,
            fileFormat=viz.dataset.file_format,
            byteSize=viz.dataset.byte_size,
            rowCount=viz.dataset.row_count,
            columnSummary=viz.dataset.column_summary_json or [],
            visibility=viz.dataset.visibility,
        ),
        template=serialize_template(viz.template),
        forkedFrom=forked_from,
        isOwner=bool(user is not None and viz.owner_id == user.id),
    )


async def _ensure_usable_dataset(db: AsyncSession, dataset_id: str, user: User) -> Dataset:
    ds = (await db.execute(select(Dataset).where(Dataset.id == dataset_id))).scalar_one_or_none()
    if ds is None:
        raise HTTPException(status_code=404, detail="Dataset not found.")
    if ds.visibility == "curated" or ds.owner_id == user.id:
        return ds
    raise HTTPException(status_code=404, detail="Dataset not found.")


async def _ensure_enabled_template(db: AsyncSession, template_slug: str) -> Template:
    tpl = (
        await db.execute(
            select(Template).where(Template.slug == template_slug, Template.enabled.is_(True))
        )
    ).scalar_one_or_none()
    if tpl is None:
        raise HTTPException(status_code=404, detail=f"Template '{template_slug}' not found.")
    return tpl


@router.get("/visualizations/mine", response_model=list[VisualizationSummaryOut])
async def list_my_visualizations(
    user: User = Depends(require_user),
    db: AsyncSession = Depends(get_db),
) -> list[VisualizationSummaryOut]:
    items = (
        await db.execute(
            select(Visualization)
            .where(Visualization.owner_id == user.id)
            .order_by(Visualization.updated_at.desc(), Visualization.created_at.desc())
        )
    ).scalars().unique().all()

    return [
        VisualizationSummaryOut(
            id=v.id,
            slug=v.slug,
            title=v.title,
            subtitle=v.subtitle,
            templateSlug=v.template_slug,
            templateName=v.template.name,
            category=v.template.category,
            datasetId=v.dataset_id,
            visibility=v.visibility,
            allowEmbed=v.allow_embed,
            forkedFromId=v.forked_from_id,
            viewCount=v.view_count,
            supportsAnimation=v.template.supports_animation,
            createdAt=v.created_at,
            updatedAt=v.updated_at,
        )
        for v in items
    ]


@router.post("/visualizations", response_model=VisualizationDetailOut, status_code=201)
async def create_visualization(
    payload: VisualizationCreateRequest,
    request: Request,
    user: User = Depends(require_user),
    db: AsyncSession = Depends(get_db),
) -> VisualizationDetailOut:
    settings = request.app.state.settings
    await ensure_visualization_quota(db, user, settings)
    await _ensure_enabled_template(db, payload.templateSlug)
    await _ensure_usable_dataset(db, payload.datasetId, user)

    viz = Visualization(
        id=str(uuid.uuid4()),
        slug=make_unique_slug(payload.title),
        title=payload.title.strip(),
        subtitle=payload.subtitle,
        template_slug=payload.templateSlug,
        dataset_id=payload.datasetId,
        column_mapping_json=payload.columnMapping,
        config_json=payload.config,
        is_curated=False,
        is_featured=False,
        view_count=0,
        visibility=payload.visibility,
        forked_from_id=None,
        allow_embed=payload.allowEmbed,
        owner_id=user.id,
    )
    db.add(viz)
    await db.commit()
    await db.refresh(viz)
    return await serialize_viz_detail(db, viz, user)


@router.get("/visualizations/{slug}", response_model=VisualizationDetailOut)
async def get_visualization(
    slug: str,
    user: User | None = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
) -> VisualizationDetailOut:
    viz = (
        await db.execute(select(Visualization).where(Visualization.slug == slug))
    ).scalar_one_or_none()
    if viz is None or not can_view_visualization(viz, user):
        raise HTTPException(status_code=404, detail="Visualization not found.")

    is_owner = user is not None and viz.owner_id == user.id
    if not is_owner:
        await db.execute(
            update(Visualization)
            .where(Visualization.id == viz.id)
            .values(view_count=Visualization.view_count + 1)
        )
        await db.commit()
        await db.refresh(viz)

    return await serialize_viz_detail(db, viz, user)


@router.patch("/visualizations/{slug}", response_model=VisualizationDetailOut)
async def update_visualization(
    slug: str,
    payload: VisualizationUpdateRequest,
    user: User = Depends(require_user),
    db: AsyncSession = Depends(get_db),
) -> VisualizationDetailOut:
    viz = (
        await db.execute(select(Visualization).where(Visualization.slug == slug))
    ).scalar_one_or_none()
    if viz is None or viz.owner_id != user.id:
        raise HTTPException(status_code=404, detail="Visualization not found.")

    fields = payload.model_fields_set
    if "title" in fields and payload.title is not None:
        viz.title = payload.title.strip()
    if "subtitle" in fields:
        viz.subtitle = payload.subtitle
    if "templateSlug" in fields and payload.templateSlug is not None:
        await _ensure_enabled_template(db, payload.templateSlug)
        viz.template_slug = payload.templateSlug
    if "datasetId" in fields and payload.datasetId is not None:
        await _ensure_usable_dataset(db, payload.datasetId, user)
        viz.dataset_id = payload.datasetId
    if "columnMapping" in fields and payload.columnMapping is not None:
        viz.column_mapping_json = payload.columnMapping
    if "config" in fields and payload.config is not None:
        viz.config_json = payload.config
    if "visibility" in fields and payload.visibility is not None:
        viz.visibility = payload.visibility
    if "allowEmbed" in fields and payload.allowEmbed is not None:
        viz.allow_embed = payload.allowEmbed

    await db.commit()
    await db.refresh(viz)
    return await serialize_viz_detail(db, viz, user)


@router.delete("/visualizations/{slug}")
async def delete_visualization(
    slug: str,
    user: User = Depends(require_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, bool | str]:
    viz = (
        await db.execute(select(Visualization).where(Visualization.slug == slug))
    ).scalar_one_or_none()
    if viz is None or viz.owner_id != user.id:
        raise HTTPException(status_code=404, detail="Visualization not found.")

    slide_count = (
        await db.execute(
            select(func.count()).select_from(StorySlide).where(StorySlide.visualization_id == viz.id)
        )
    ).scalar_one()
    if slide_count > 0:
        raise HTTPException(
            status_code=409,
            detail=f"Cannot delete visualization because it is used in {slide_count} story slide(s). Remove it from those slides first.",
        )

    await db.execute(
        update(Visualization)
        .where(Visualization.forked_from_id == viz.id)
        .values(forked_from_id=None)
    )
    await db.delete(viz)
    await db.commit()
    return {"deleted": True, "slug": slug}


@router.post("/visualizations/{slug}/fork", response_model=VisualizationDetailOut, status_code=201)
async def fork_visualization(
    slug: str,
    request: Request,
    user: User = Depends(require_user),
    db: AsyncSession = Depends(get_db),
) -> VisualizationDetailOut:
    settings = request.app.state.settings
    await ensure_visualization_quota(db, user, settings)

    source = (
        await db.execute(select(Visualization).where(Visualization.slug == slug))
    ).scalar_one_or_none()
    if source is None or not can_view_visualization(source, user):
        raise HTTPException(status_code=404, detail="Visualization not found.")

    forked = Visualization(
        id=str(uuid.uuid4()),
        slug=make_unique_slug(source.title),
        title=source.title,
        subtitle=source.subtitle,
        template_slug=source.template_slug,
        dataset_id=source.dataset_id,
        column_mapping_json=dict(source.column_mapping_json or {}),
        config_json=dict(source.config_json or {}),
        is_curated=False,
        is_featured=False,
        view_count=0,
        visibility="private",
        forked_from_id=source.id,
        allow_embed=True,
        owner_id=user.id,
    )
    db.add(forked)
    await db.commit()
    await db.refresh(forked)
    return await serialize_viz_detail(db, forked, user)
