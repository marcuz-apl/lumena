from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import inspect, text

from app.config import Settings, get_settings
from app.db.models import Base
from app.db.session import create_db_engine, create_session_factory
from app.routers import admin, auth, datasets, embed, events, health, showcases, stories, templates, visualizations
from app.services.quota_service import QuotaExceededError
from app.services.seed_loader import seed_database


def _ensure_phase2_columns(sync_conn) -> None:
    """Idempotently add Phase 2 columns on pre-existing Phase 1 databases."""
    inspector = inspect(sync_conn)
    if "visualizations" not in inspector.get_table_names():
        return
    existing = {col["name"] for col in inspector.get_columns("visualizations")}
    if "visibility" not in existing:
        sync_conn.execute(
            text("ALTER TABLE visualizations ADD COLUMN visibility VARCHAR(24) NOT NULL DEFAULT 'public'")
        )
    if "forked_from_id" not in existing:
        sync_conn.execute(
            text("ALTER TABLE visualizations ADD COLUMN forked_from_id VARCHAR(36)")
        )
    if "allow_embed" not in existing:
        sync_conn.execute(
            text("ALTER TABLE visualizations ADD COLUMN allow_embed BOOLEAN NOT NULL DEFAULT TRUE")
        )


def create_app(settings: Settings | None = None, static_dir: Path | None = None) -> FastAPI:
    cfg = settings or get_settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        cfg.datasets_path.mkdir(parents=True, exist_ok=True)
        engine = create_db_engine(cfg.database_url)
        session_factory = create_session_factory(engine)
        app.state.settings = cfg
        app.state.engine = engine
        app.state.session_factory = session_factory

        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
            await conn.run_sync(_ensure_phase2_columns)
        async with session_factory() as session:
            await seed_database(session, cfg)
        try:
            yield
        finally:
            await engine.dispose()

    app = FastAPI(title=cfg.lumena_brand_name, version=cfg.app_version, lifespan=lifespan)

    @app.middleware("http")
    async def frame_security_headers(request: Request, call_next):
        response = await call_next(request)
        path = request.url.path
        if path == "/embed" or path.startswith("/embed/"):
            if "x-frame-options" in response.headers:
                del response.headers["x-frame-options"]
            response.headers["Content-Security-Policy"] = (
                f"frame-ancestors {cfg.embed_frame_ancestors}"
            )
        else:
            response.headers["X-Frame-Options"] = "SAMEORIGIN"
        return response

    @app.exception_handler(QuotaExceededError)
    async def quota_exceeded_handler(_request: Request, exc: QuotaExceededError) -> JSONResponse:
        return JSONResponse(
            status_code=exc.status_code,
            content={"detail": exc.detail, "quota": exc.quota.model_dump()},
        )

    app.include_router(health.router)
    app.include_router(auth.router)
    app.include_router(templates.router)
    app.include_router(showcases.router)
    app.include_router(visualizations.router)
    app.include_router(stories.router)
    app.include_router(embed.router)
    app.include_router(datasets.router)
    app.include_router(events.router)
    app.include_router(admin.router)

    frontend_dist = static_dir or (Path(__file__).resolve().parents[1] / "frontend_dist")
    if not frontend_dist.exists():
        alt = Path(__file__).resolve().parents[2] / "frontend" / "dist"
        if alt.exists():
            frontend_dist = alt

    if frontend_dist.exists():
        assets_dir = frontend_dist / "assets"
        if assets_dir.exists():
            app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")
        geo_dir = frontend_dist / "geo"
        if geo_dir.exists():
            app.mount("/geo", StaticFiles(directory=str(geo_dir)), name="geo")

        @app.get("/{full_path:path}", include_in_schema=False)
        async def spa_fallback(full_path: str):
            if full_path == "api" or full_path.startswith("api/"):
                raise HTTPException(status_code=404, detail="Not found")
            candidate = (frontend_dist / full_path).resolve()
            if full_path and candidate.is_file() and frontend_dist.resolve() in candidate.parents:
                return FileResponse(candidate)
            return FileResponse(frontend_dist / "index.html")

    return app


app = create_app()
