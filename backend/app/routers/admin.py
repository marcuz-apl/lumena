from datetime import datetime
from typing import Any

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel
from sqlalchemy import desc, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import Dataset, Template, Visualization, VisitLog
from app.db.session import get_db

router = APIRouter(prefix="/api/v1/admin", tags=["admin"])


class AdminTemplateRow(BaseModel):
    slug: str
    name: str
    category: str
    enabled: bool
    supportsAnimation: bool
    sortOrder: int


class AdminShowcaseRow(BaseModel):
    slug: str
    title: str
    templateSlug: str
    isFeatured: bool
    viewCount: int
    sourceName: str | None


class AdminVisitLogRow(BaseModel):
    id: int
    eventType: str
    path: str
    vizSlug: str | None
    templateSlug: str | None
    sessionHashShort: str | None
    createdAt: datetime


class AdminOverviewResponse(BaseModel):
    readOnly: bool = True
    brandName: str
    version: str
    dbDialect: str
    maxGuestUploadMb: int
    maxUserUploadMb: int
    counts: dict[str, int]
    eventsByType: dict[str, int]
    templates: list[AdminTemplateRow]
    showcases: list[AdminShowcaseRow]
    recentVisits: list[AdminVisitLogRow]


@router.get("/overview", response_model=AdminOverviewResponse)
async def get_admin_overview(
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> AdminOverviewResponse:
    settings = request.app.state.settings

    tpl_rows = (
        await db.execute(select(Template).order_by(Template.sort_order.asc(), Template.id.asc()))
    ).scalars().all()
    viz_rows = (
        await db.execute(
            select(Visualization).order_by(Visualization.is_featured.desc(), Visualization.view_count.desc())
        )
    ).scalars().all()
    ds_count = (await db.execute(select(func.count(Dataset.id)))).scalar_one()
    visit_count = (await db.execute(select(func.count(VisitLog.id)))).scalar_one()

    event_rows: list[Any] = (
        await db.execute(select(VisitLog.event_type, func.count(VisitLog.id)).group_by(VisitLog.event_type))
    ).all()
    events_by_type = {str(ev): int(cnt) for ev, cnt in event_rows}

    recent_rows = (
        await db.execute(select(VisitLog).order_by(desc(VisitLog.created_at), desc(VisitLog.id)).limit(25))
    ).scalars().all()

    return AdminOverviewResponse(
        readOnly=True,
        brandName=settings.lumena_brand_name,
        version=settings.app_version,
        dbDialect=settings.db_dialect,
        maxGuestUploadMb=settings.max_guest_upload_mb,
        maxUserUploadMb=settings.max_user_upload_mb,
        counts={
            "templates": len(tpl_rows),
            "showcases": len(viz_rows),
            "datasets": int(ds_count),
            "visitLogs": int(visit_count),
            "totalViews": sum(v.view_count for v in viz_rows),
        },
        eventsByType=events_by_type,
        templates=[
            AdminTemplateRow(
                slug=t.slug,
                name=t.name,
                category=t.category,
                enabled=t.enabled,
                supportsAnimation=t.supports_animation,
                sortOrder=t.sort_order,
            )
            for t in tpl_rows
        ],
        showcases=[
            AdminShowcaseRow(
                slug=v.slug,
                title=v.title,
                templateSlug=v.template_slug,
                isFeatured=v.is_featured,
                viewCount=v.view_count,
                sourceName=v.dataset.source_name if v.dataset else None,
            )
            for v in viz_rows
        ],
        recentVisits=[
            AdminVisitLogRow(
                id=row.id,
                eventType=row.event_type,
                path=row.path,
                vizSlug=row.viz_slug,
                templateSlug=row.template_slug,
                sessionHashShort=row.session_hash[:12] if row.session_hash else None,
                createdAt=row.created_at,
            )
            for row in recent_rows
        ],
    )
