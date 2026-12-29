from fastapi import APIRouter, Depends, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import VisitLog
from app.db.session import get_db
from app.schemas import VisitEventIn, VisitEventOut
from app.services.visit_logger import compute_daily_session_hash

router = APIRouter(prefix="/api/v1", tags=["events"])


@router.post("/events/visit", response_model=VisitEventOut, status_code=status.HTTP_201_CREATED)
async def record_visit(
    payload: VisitEventIn,
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> VisitEventOut:
    entry = VisitLog(
        event_type=payload.eventType,
        path=payload.path,
        viz_slug=payload.vizSlug,
        template_slug=payload.templateSlug,
        referrer=payload.referrer,
        session_hash=compute_daily_session_hash(request),
    )
    db.add(entry)
    await db.commit()
    await db.refresh(entry)
    return VisitEventOut(id=entry.id, eventType=entry.event_type, recorded=True)
