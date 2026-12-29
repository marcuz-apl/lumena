from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import Template, Visualization
from app.db.session import get_db
from app.routers.templates import serialize_template
from app.schemas import DatasetOut, ShowcaseDetailOut, ShowcaseSummaryOut, VisualizationOut

router = APIRouter(prefix="/api/v1", tags=["showcases"])


@router.get("/showcases", response_model=list[ShowcaseSummaryOut])
async def list_showcases(
    category: str | None = Query(default=None),
    featured: bool | None = Query(default=None),
    db: AsyncSession = Depends(get_db),
) -> list[ShowcaseSummaryOut]:
    stmt = (
        select(Visualization)
        .join(Template, Visualization.template_slug == Template.slug)
        .where(Visualization.is_curated.is_(True), Template.enabled.is_(True))
        .order_by(Visualization.is_featured.desc(), Template.sort_order.asc(), Visualization.created_at.desc())
    )
    if category:
        stmt = stmt.where(Template.category == category)
    if featured is not None:
        stmt = stmt.where(Visualization.is_featured.is_(featured))

    items = (await db.execute(stmt)).scalars().unique().all()
    return [
        ShowcaseSummaryOut(
            id=v.id,
            slug=v.slug,
            title=v.title,
            subtitle=v.subtitle,
            templateSlug=v.template_slug,
            templateName=v.template.name,
            category=v.template.category,
            datasetId=v.dataset_id,
            sourceName=v.dataset.source_name,
            isFeatured=v.is_featured,
            viewCount=v.view_count,
            supportsAnimation=v.template.supports_animation,
        )
        for v in items
    ]


@router.get("/showcases/{slug}", response_model=ShowcaseDetailOut)
async def get_showcase(slug: str, db: AsyncSession = Depends(get_db)) -> ShowcaseDetailOut:
    viz = (
        await db.execute(select(Visualization).where(Visualization.slug == slug))
    ).scalar_one_or_none()
    if viz is None:
        raise HTTPException(status_code=404, detail=f"Showcase '{slug}' not found.")

    await db.execute(
        update(Visualization)
        .where(Visualization.id == viz.id)
        .values(view_count=Visualization.view_count + 1)
    )
    await db.commit()
    await db.refresh(viz)

    return ShowcaseDetailOut(
        visualization=VisualizationOut(
            id=viz.id,
            slug=viz.slug,
            title=viz.title,
            subtitle=viz.subtitle,
            templateSlug=viz.template_slug,
            datasetId=viz.dataset_id,
            columnMapping=viz.column_mapping_json,
            config=viz.config_json,
            thumbnailPath=viz.thumbnail_path,
            isCurated=viz.is_curated,
            isFeatured=viz.is_featured,
            viewCount=viz.view_count,
            createdAt=viz.created_at,
        ),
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
            columnSummary=viz.dataset.column_summary_json,
            visibility=viz.dataset.visibility,
        ),
        template=serialize_template(viz.template),
    )
