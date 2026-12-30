import uuid

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import Session as DbSession, User
from app.db.session import get_db
from app.schemas import AuthResponse, LoginRequest, RegisterRequest, UserOut
from app.services.auth_service import (
    SESSION_COOKIE_NAME,
    clear_session_cookie,
    create_session,
    hash_password,
    hash_session_token,
    require_user,
    set_session_cookie,
    verify_password,
)
from app.services.quota_service import get_quota_summary

router = APIRouter(prefix="/api/v1/auth", tags=["auth"])


def _to_user_out(user: User) -> UserOut:
    return UserOut(
        id=user.id,
        email=user.email,
        displayName=user.display_name,
        role=user.role,
        storageUsedBytes=user.storage_used_bytes,
        createdAt=user.created_at,
    )


@router.post("/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
async def register(
    payload: RegisterRequest,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
) -> AuthResponse:
    email = payload.email.strip().lower()
    display_name = payload.displayName.strip()
    if not display_name:
        raise HTTPException(status_code=422, detail="Display name is required.")

    existing = (await db.execute(select(User).where(User.email == email))).scalar_one_or_none()
    if existing is not None:
        raise HTTPException(status_code=409, detail="An account with this email already exists.")

    user = User(
        id=str(uuid.uuid4()),
        email=email,
        display_name=display_name,
        password_hash=hash_password(payload.password),
        role="user",
        is_active=True,
        storage_used_bytes=0,
    )
    db.add(user)
    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(status_code=409, detail="An account with this email already exists.")
    await db.refresh(user)

    settings = request.app.state.settings
    raw_token = await create_session(
        db=db,
        user_id=user.id,
        ttl_days=settings.session_ttl_days,
        user_agent=request.headers.get("user-agent"),
    )
    set_session_cookie(response, raw_token, settings)
    quota = await get_quota_summary(db, user, settings)
    return AuthResponse(user=_to_user_out(user), quota=quota)


@router.post("/login", response_model=AuthResponse)
async def login(
    payload: LoginRequest,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
) -> AuthResponse:
    email = payload.email.strip().lower()
    user = (await db.execute(select(User).where(User.email == email))).scalar_one_or_none()
    if user is None or not user.is_active or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    settings = request.app.state.settings
    raw_token = await create_session(
        db=db,
        user_id=user.id,
        ttl_days=settings.session_ttl_days,
        user_agent=request.headers.get("user-agent"),
    )
    set_session_cookie(response, raw_token, settings)
    quota = await get_quota_summary(db, user, settings)
    return AuthResponse(user=_to_user_out(user), quota=quota)


@router.post("/logout")
async def logout(
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
) -> dict[str, bool]:
    raw_token = request.cookies.get(SESSION_COOKIE_NAME)
    if raw_token:
        session_id = hash_session_token(raw_token)
        await db.execute(delete(DbSession).where(DbSession.id == session_id))
        await db.commit()
    clear_session_cookie(response, request.app.state.settings)
    return {"ok": True}


@router.get("/me", response_model=AuthResponse)
async def me(
    request: Request,
    user: User = Depends(require_user),
    db: AsyncSession = Depends(get_db),
) -> AuthResponse:
    quota = await get_quota_summary(db, user, request.app.state.settings)
    return AuthResponse(user=_to_user_out(user), quota=quota)
