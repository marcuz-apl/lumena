from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import Template
from app.db.session import get_db
from app.schemas import TemplateOut

router = APIRouter(prefix="/api/v1", tags=["templates"])


def serialize_template(t: Template) -> TemplateOut:
    return TemplateOut(
        id=t.id,
        slug=t.slug,
        name=t.name,
        category=t.category,
        description=t.description,
        supportsAnimation=t.supports_animation,
        variants=t.variants_json,
        defaultConfig=t.default_config_json,
        enabled=t.enabled,
        sortOrder=t.sort_order,
    )


@router.get("/templates", response_model=list[TemplateOut])
async def list_templates(db: AsyncSession = Depends(get_db)) -> list[TemplateOut]:
    rows = (
        await db.execute(
            select(Template)
            .where(Template.enabled.is_(True))
            .order_by(Template.sort_order.asc(), Template.id.asc())
        )
    ).scalars().all()
    return [serialize_template(t) for t in rows]
