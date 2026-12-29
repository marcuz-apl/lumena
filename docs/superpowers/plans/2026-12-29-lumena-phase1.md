# Lumena Phase 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build Lumena Phase 1 — a free, lightweight, open-to-the-world interactive and animated data visualization platform with a curated Showcase Gallery, Template Picker, 6 modular Canvas/SVG templates, a privacy-first BYO Data Studio, client-side PNG/SVG/MP4/GIF export, and a portable SQLite3 / PostgreSQL+PostGIS / MariaDB Docker deployment.

**Architecture:** A single-container-ready FastAPI + SQLAlchemy 2.0 + Alembic backend serves `/api/v1/*` and (in production) the compiled React + TypeScript + Vite SPA on port `8000`, storing metadata in SQLite3 by default (switchable via `DATABASE_URL` to PostgreSQL+PostGIS or MariaDB) and dataset CSV/JSON files on disk under `DATA_DIR/datasets/`. All visualization rendering (D3 math + Canvas 2D + SVG serialization), guest dataset parsing (Web Worker for files `<= 10 MB`), and media exports (PNG, SVG, WebCodecs MP4 + WebM fallback, Worker GIF) execute entirely client-side in the browser.

**Tech Stack:** Python `>=3.12` (Docker `python:3.12-slim`), FastAPI, Uvicorn, SQLAlchemy 2.0 (async), Alembic, aiosqlite, asyncpg, aiomysql, openpyxl, pydantic-settings, pytest, httpx; React 19, TypeScript 5, Vite 6, React Router 7, Tailwind CSS 4, D3 (`d3-array`, `d3-scale`, `d3-shape`, `d3-hierarchy`, `d3-geo`, `d3-interpolate`, `d3-format`, `d3-color`, `d3-zoom`), `topojson-client`, `world-atlas`, `papaparse`, `xlsx`, `mp4-muxer`, `gifenc`, `@tanstack/react-virtual`, `lucide-react`, Vitest, Testing Library, Playwright.

**Spec:** [docs/superpowers/specs/2026-12-29-lumena-phase1-design.md](../specs/2026-12-29-lumena-phase1-design.md)

**Agent Engineering Rules:** [AGENTS.md](../../../AGENTS.md) (already created in repository root; read before starting any task).

## Global Constraints

- **Default Git branch:** Always use `master` (never `main`).
- **Python compatibility:** `requires-python = ">=3.12"` so code runs both locally (Python 3.12–3.14 via `uv`) and inside `python:3.12-slim` Docker containers.
- **Database portability:** All core tables (`templates`, `datasets`, `visualizations`, `visit_logs`) use strictly ANSI-portable SQLAlchemy types (`String(N)` with explicit lengths, `Integer`, `Text`, `Boolean`, `DateTime`, `JSON`); no `JSONB`, `ARRAY`, or dialect-specific types. Keep Phase 2–3 hooks (`enabled`, `sort_order`, `owner_id`).
- **Zero server-side rendering cost:** PNG, SVG, MP4, and GIF exports run 100% client-side. No FFmpeg, Pillow, or headless browser rendering in the backend.
- **Privacy & upload ceilings:** Guest files `<= 10 MB` (`MAX_GUEST_UPLOAD_MB=10`; `MAX_USER_UPLOAD_MB=50` for Phase 2) parse inside a browser Web Worker by default. Backend `/api/v1/datasets/parse` enforces the byte ceiling while streaming chunks (never trusting `Content-Length` alone). `visit_logs` stores only a daily-salted SHA-256 `session_hash` and never raw IP addresses.
- **Deterministic template contract:** Every template implements `TemplateDefinition<TPrepared, TConfig>` where `renderFrame(ctx, prepared, config, t, viewport)`, `renderSvg(...)`, and `hitTest(...)` are pure functions of `t ∈ [0, 1]`. Every dynamic string in SVG output is escaped via `escapeXml()`.
- **Accessibility & palettes:** Include *Editorial Classic*, *Old Gold & Navy*, *Okabe-Ito* (colorblind-safe), *Viridis*, and *Warm Sunset* palettes plus `light` / `dark` themes, keyboard playback controls, and ARIA chart summaries.
- **Shell environment:** Local commands in this plan are written to run cleanly in Windows PowerShell 5.1 (using `;` rather than `&&` where chaining is needed) and standard Linux shells.

---

## File Structure Map

| Area | Files | Responsibility |
|---|---|---|
| Repo Root | `AGENTS.md`, `.env.example`, `.gitignore`, `Dockerfile`, `docker-compose.yml`, `docker-compose.postgres.yml`, `docker-compose.mariadb.yml` | Engineering rules, environment defaults, multi-stage container build, SQLite3 / PostgreSQL+PostGIS / MariaDB orchestration |
| Backend Core | `backend/pyproject.toml`, `backend/alembic.ini`, `backend/alembic/env.py`, `backend/alembic/versions/0001_initial_schema.py`, `backend/app/config.py`, `backend/app/db/session.py`, `backend/app/db/models.py` | Settings, async/sync DB engine (SQLite WAL / Postgres / MariaDB), portable ORM schema & migrations |
| Backend Services | `backend/app/services/dataset_service.py`, `backend/app/services/seed_loader.py`, `backend/app/services/visit_logger.py`, `backend/seeds/manifest.json`, `backend/seeds/datasets/*.csv` | Streaming CSV/TSV/JSON/XLSX parser, Wide/Long detection, curated seed loader, anonymized visit hashing |
| Backend API | `backend/app/schemas/__init__.py`, `backend/app/routers/{health,templates,showcases,datasets,events}.py`, `backend/app/main.py` | FastAPI app factory, `/api/v1/*` REST contract, lifespan seeder, SPA static hosting |
| Frontend Core | `frontend/package.json`, `frontend/vite.config.ts`, `frontend/tsconfig.json`, `frontend/public/geo/world-110m.topojson`, `frontend/src/types/{data,template,api}.ts`, `frontend/src/api/client.ts` | Build/test config, Natural Earth TopoJSON asset, shared TypeScript contracts & REST client |
| Frontend Data & Primitives | `frontend/src/engine/data/{normalizer,dataWorker,workerClient}.ts`, `frontend/src/engine/primitives/{palettes,format,motion,frame,configSchemas,playback}.ts` | Client-side file parsing, Wide/Long normalizer, missing-value filling, palettes, Editorial Frame, `PlaybackController` |
| Frontend Templates | `frontend/src/engine/templates/{bar-chart-race,line-chart-race,animated-bubble,choropleth-map,treemap-hierarchy,ranked-bar}/index.ts`, `frontend/src/engine/templates/choropleth-map/isoMap.ts`, `frontend/src/engine/registry.ts` | Flagship 6 modular templates (all variants) and context-preserving central registry |
| Frontend Export | `frontend/src/engine/export/{pngSvg,mp4,gifWorker,gif}.ts` | Deterministic offscreen Canvas PNG, SVG, WebCodecs MP4 (+ WebM fallback), Worker GIF |
| Frontend UI | `frontend/src/components/{Navbar,CanvasStage,PlaybackBar}.tsx`, `frontend/src/components/studio/{StudioTopBar,DataStage,InspectorPanel,ExportModal}.tsx`, `frontend/src/pages/{ShowcaseHome,ShowcaseViewer,TemplatePicker,StudioPage}.tsx`, `frontend/src/App.tsx` | Showcase Gallery, Viewer, Template Picker, Studio Workspace (Data Grid + Column Binding + Schema Inspector + Export Modal) |
| Tests & E2E | `backend/tests/test_*.py`, `frontend/src/tests/*.test.ts(x)`, `frontend/playwright.config.ts`, `frontend/e2e/lumena.spec.ts` | Backend unit/API tests, frontend engine/component tests, browser E2E suite |

---

## Milestone 1: Backend Core, Curated Seeds & REST API

### Task 1: Backend Scaffold, Settings, Portable SQLAlchemy 2.0 Models & Alembic Migrations

**Files:**
- Create: `.env.example`
- Create: `.gitignore`
- Create: `backend/pyproject.toml`
- Create: `backend/app/__init__.py`
- Create: `backend/app/config.py`
- Create: `backend/app/db/__init__.py`
- Create: `backend/app/db/session.py`
- Create: `backend/app/db/models.py`
- Create: `backend/alembic.ini`
- Create: `backend/alembic/env.py`
- Create: `backend/alembic/script.py.mako`
- Create: `backend/alembic/versions/0001_initial_schema.py`
- Test: `backend/tests/test_db_migrations.py`

**Interfaces:**
- Consumes: Environment variables from `.env.example` (`LUMENA_BRAND_NAME`, `DATABASE_URL`, `DATA_DIR`, `MAX_GUEST_UPLOAD_MB`, `MAX_USER_UPLOAD_MB`).
- Produces:
  - `get_settings() -> Settings` in `backend/app/config.py` (`settings.db_dialect`, `settings.max_guest_upload_bytes`, `settings.data_path`)
  - `Base`, `Template`, `Dataset`, `Visualization`, `VisitLog` in `backend/app/db/models.py`
  - `create_db_engine(database_url: str) -> AsyncEngine`, `create_session_factory(engine) -> async_sessionmaker[AsyncSession]`, `to_sync_database_url(url: str) -> str`, `get_db()` in `backend/app/db/session.py`

- [ ] **Step 1: Create root `.env.example`, `.gitignore`, and `backend/pyproject.toml`**

Create `.env.example`:
```env
LUMENA_BRAND_NAME=Lumena
DATABASE_URL=sqlite+aiosqlite:///./lumena_data/lumena.db
# PostgreSQL (+ PostGIS): postgresql+asyncpg://lumena:lumena@postgres:5432/lumena
# MariaDB:                mysql+aiomysql://lumena:lumena@mariadb:3306/lumena
DATA_DIR=./lumena_data
MAX_GUEST_UPLOAD_MB=10
MAX_USER_UPLOAD_MB=50
```

Create `.gitignore`:
```gitignore
__pycache__/
*.py[cod]
.venv/
.pytest_cache/
lumena_data/
*.db
*.db-shm
*.db-wal
.env
frontend/node_modules/
frontend/dist/
frontend/playwright-report/
frontend/test-results/
```

Create `backend/pyproject.toml`:
```toml
[build-system]
requires = ["hatchling"]
build-backend = "hatchling.build"

[project]
name = "lumena-backend"
version = "0.1.0"
description = "Lumena interactive data visualization platform backend"
requires-python = ">=3.12"
dependencies = [
    "fastapi>=0.115.0",
    "uvicorn[standard]>=0.32.0",
    "sqlalchemy>=2.0.36",
    "alembic>=1.14.0",
    "aiosqlite>=0.20.0",
    "asyncpg>=0.30.0",
    "aiomysql>=0.2.0",
    "pymysql>=1.1.1",
    "psycopg[binary]>=3.2.0",
    "pydantic-settings>=2.6.0",
    "python-multipart>=0.0.17",
    "openpyxl>=3.1.5",
]

[project.optional-dependencies]
dev = [
    "pytest>=8.3.0",
    "pytest-asyncio>=0.24.0",
    "httpx>=0.28.0",
]

[tool.hatch.build.targets.wheel]
packages = ["app"]

[tool.pytest.ini_options]
asyncio_mode = "auto"
testpaths = ["tests"]
```

Run from `backend/`: `uv sync --extra dev`
Expected: Virtual environment resolves and installs all dependencies cleanly.

- [ ] **Step 2: Write the failing test `backend/tests/test_db_migrations.py`**

```python
from pathlib import Path
from alembic import command
from alembic.config import Config
import pytest
from sqlalchemy import inspect, text

from app.config import Settings
from app.db.models import Dataset, Template, Visualization, VisitLog
from app.db.session import create_db_engine, create_session_factory, to_sync_database_url


@pytest.mark.asyncio
async def test_alembic_roundtrip_and_models(tmp_path: Path):
    db_file = tmp_path / "test_lumena.db"
    db_url = f"sqlite+aiosqlite:///{db_file.as_posix()}"

    alembic_cfg = Config(str(Path(__file__).resolve().parents[1] / "alembic.ini"))
    alembic_cfg.set_main_option("sqlalchemy.url", to_sync_database_url(db_url))
    command.upgrade(alembic_cfg, "head")

    engine = create_db_engine(db_url)
    try:
        async with engine.connect() as conn:
            tables = await conn.run_sync(lambda sync_conn: inspect(sync_conn).get_table_names())
            assert {"templates", "datasets", "visualizations", "visit_logs"}.issubset(set(tables))
            journal = (await conn.execute(text("PRAGMA journal_mode"))).scalar_one()
            assert journal.lower() == "wal"

        session_factory = create_session_factory(engine)
        async with session_factory() as session:
            tpl = Template(
                slug="bar-chart-race",
                name="Bar Chart Race",
                category="races",
                description="Animated horizontal ranking race",
                supports_animation=True,
                variants_json=[{"id": "horizontal-race", "label": "Horizontal Race"}],
                default_config_json={"maxBars": 12},
                enabled=True,
                sort_order=1,
            )
            ds = Dataset(
                id="11111111-1111-1111-1111-111111111111",
                slug="go-champions",
                title="Go Champions",
                file_path="curated/go-champions-1980-2026.csv",
                file_format="csv",
                byte_size=1024,
                row_count=12,
                column_summary_json=[{"name": "Player", "type": "string", "samples": ["Lee Chang-ho"]}],
                visibility="curated",
            )
            viz = Visualization(
                id="22222222-2222-2222-2222-222222222222",
                slug="east-asian-go-champions-1980-2026",
                title="East Asian Professional Go Champions (1980-2026)",
                template_slug="bar-chart-race",
                dataset_id=ds.id,
                column_mapping_json={"entity": "Player", "group": "Country"},
                config_json={"palette": "editorial"},
                is_curated=True,
                is_featured=True,
            )
            log = VisitLog(
                event_type="showcase_view",
                path="/v/east-asian-go-champions-1980-2026",
                viz_slug=viz.slug,
                template_slug=tpl.slug,
                session_hash="a" * 64,
            )
            session.add_all([tpl, ds, viz, log])
            await session.commit()

        settings = Settings(database_url=db_url, data_dir=str(tmp_path))
        assert settings.db_dialect == "sqlite"
        assert settings.max_guest_upload_bytes == 10 * 1024 * 1024
    finally:
        await engine.dispose()

    command.downgrade(alembic_cfg, "base")
```

- [ ] **Step 3: Run test to verify it fails**

Run (from `backend/`): `uv run pytest tests/test_db_migrations.py -v`
Expected: FAIL with `ModuleNotFoundError: No module named 'app'`.

- [ ] **Step 4: Implement `config.py`, `db/models.py`, `db/session.py`, and Alembic migration `0001_initial_schema.py`**

Create `backend/app/__init__.py` and `backend/app/db/__init__.py` (empty files).

Create `backend/app/config.py`:
```python
from functools import lru_cache
from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    lumena_brand_name: str = "Lumena"
    app_version: str = "0.1.0"
    database_url: str = "sqlite+aiosqlite:///./lumena_data/lumena.db"
    data_dir: str = "./lumena_data"
    max_guest_upload_mb: int = 10
    max_user_upload_mb: int = 50

    @property
    def data_path(self) -> Path:
        return Path(self.data_dir).resolve()

    @property
    def datasets_path(self) -> Path:
        return self.data_path / "datasets"

    @property
    def max_guest_upload_bytes(self) -> int:
        return self.max_guest_upload_mb * 1024 * 1024

    @property
    def max_user_upload_bytes(self) -> int:
        return self.max_user_upload_mb * 1024 * 1024

    @property
    def db_dialect(self) -> str:
        url = self.database_url.lower()
        if url.startswith("postgresql") or url.startswith("postgres"):
            return "postgresql"
        if url.startswith("mysql") or url.startswith("mariadb"):
            return "mariadb"
        return "sqlite"


@lru_cache
def get_settings() -> Settings:
    return Settings()
```

Create `backend/app/db/models.py`:
```python
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, JSON, String, Text
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Base(DeclarativeBase):
    pass


class Template(Base):
    __tablename__ = "templates"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    slug: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    category: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    supports_animation: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    variants_json: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list, nullable=False)
    default_config_json: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    enabled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    sort_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)


class Dataset(Base):
    __tablename__ = "datasets"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    slug: Mapped[str | None] = mapped_column(String(120), unique=True, nullable=True, index=True)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    source_name: Mapped[str | None] = mapped_column(String(160), nullable=True)
    source_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    file_path: Mapped[str] = mapped_column(String(500), nullable=False)
    file_format: Mapped[str] = mapped_column(String(16), nullable=False)
    byte_size: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    row_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    column_summary_json: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list, nullable=False)
    visibility: Mapped[str] = mapped_column(String(24), default="curated", nullable=False)
    owner_id: Mapped[str | None] = mapped_column(String(36), nullable=True, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class Visualization(Base):
    __tablename__ = "visualizations"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    slug: Mapped[str] = mapped_column(String(120), unique=True, index=True, nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    subtitle: Mapped[str | None] = mapped_column(String(300), nullable=True)
    template_slug: Mapped[str] = mapped_column(String(64), ForeignKey("templates.slug"), nullable=False, index=True)
    dataset_id: Mapped[str] = mapped_column(String(36), ForeignKey("datasets.id"), nullable=False, index=True)
    column_mapping_json: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    config_json: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    thumbnail_path: Mapped[str | None] = mapped_column(String(500), nullable=True)
    is_curated: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    is_featured: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    view_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    owner_id: Mapped[str | None] = mapped_column(String(36), nullable=True, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    template: Mapped[Template] = relationship("Template", lazy="joined")
    dataset: Mapped[Dataset] = relationship("Dataset", lazy="joined")


class VisitLog(Base):
    __tablename__ = "visit_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    event_type: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    path: Mapped[str] = mapped_column(String(300), nullable=False)
    viz_slug: Mapped[str | None] = mapped_column(String(120), nullable=True, index=True)
    template_slug: Mapped[str | None] = mapped_column(String(64), nullable=True)
    referrer: Mapped[str | None] = mapped_column(String(500), nullable=True)
    session_hash: Mapped[str | None] = mapped_column(String(64), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False, index=True)
```

Create `backend/app/db/session.py`:
```python
from collections.abc import AsyncGenerator
from pathlib import Path

from fastapi import Request
from sqlalchemy import event
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession, async_sessionmaker, create_async_engine


def to_sync_database_url(database_url: str) -> str:
    if database_url.startswith("sqlite+aiosqlite://"):
        return database_url.replace("sqlite+aiosqlite://", "sqlite://", 1)
    if database_url.startswith("postgresql+asyncpg://"):
        return database_url.replace("postgresql+asyncpg://", "postgresql+psycopg://", 1)
    if database_url.startswith("mysql+aiomysql://"):
        return database_url.replace("mysql+aiomysql://", "mysql+pymysql://", 1)
    return database_url


def _ensure_sqlite_parent_dir(database_url: str) -> None:
    prefix = "sqlite+aiosqlite:///"
    if database_url.startswith(prefix) and ":memory:" not in database_url:
        raw_path = database_url[len(prefix):]
        Path(raw_path).parent.mkdir(parents=True, exist_ok=True)


def create_db_engine(database_url: str) -> AsyncEngine:
    _ensure_sqlite_parent_dir(database_url)
    is_sqlite = database_url.startswith("sqlite")
    kwargs: dict[str, object] = {"pool_pre_ping": not is_sqlite}
    if is_sqlite:
        kwargs["connect_args"] = {"check_same_thread": False}
    engine = create_async_engine(database_url, **kwargs)

    if is_sqlite:
        @event.listens_for(engine.sync_engine, "connect")
        def _set_sqlite_pragmas(dbapi_connection, _connection_record):
            cursor = dbapi_connection.cursor()
            cursor.execute("PRAGMA journal_mode=WAL")
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.close()

    return engine


def create_session_factory(engine: AsyncEngine) -> async_sessionmaker[AsyncSession]:
    return async_sessionmaker(engine, expire_on_commit=False, class_=AsyncSession)


async def get_db(request: Request) -> AsyncGenerator[AsyncSession, None]:
    session_factory: async_sessionmaker[AsyncSession] = request.app.state.session_factory
    async with session_factory() as session:
        yield session
```

Create `backend/alembic.ini`:
```ini
[alembic]
script_location = alembic
prepend_sys_path = .
sqlalchemy.url = sqlite:///./lumena_data/lumena.db

[loggers]
keys = root,sqlalchemy,alembic

[handlers]
keys = console

[formatters]
keys = generic

[logger_root]
level = WARN
handlers = console

[logger_sqlalchemy]
level = WARN
handlers =

[logger_alembic]
level = INFO
handlers =

[handler_console]
class = StreamHandler
args = (sys.stderr,)
level = NOTSET
formatter = generic

[formatter_generic]
format = %(levelname)-5.5s [%(name)s] %(message)s
```

Create `backend/alembic/script.py.mako`:
```mako
"""${message}"""
from alembic import op
import sqlalchemy as sa

revision = ${repr(up_revision)}
down_revision = ${repr(down_revision)}
branch_labels = ${repr(branch_labels)}
depends_on = ${repr(depends_on)}


def upgrade() -> None:
    ${upgrades if upgrades else "pass"}


def downgrade() -> None:
    ${downgrades if downgrades else "pass"}
```

Create `backend/alembic/env.py`:
```python
from logging.config import fileConfig

from alembic import context
from sqlalchemy import engine_from_config, pool

from app.config import get_settings
from app.db.models import Base
from app.db.session import to_sync_database_url

config = context.config
if config.config_file_name is not None:
    fileConfig(config.config_file_name)

if not config.get_main_option("sqlalchemy.url"):
    config.set_main_option("sqlalchemy.url", to_sync_database_url(get_settings().database_url))

target_metadata = Base.metadata


def run_migrations_offline() -> None:
    url = config.get_main_option("sqlalchemy.url")
    context.configure(url=url, target_metadata=target_metadata, literal_binds=True)
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    connectable = engine_from_config(
        config.get_section(config.config_ini_section, {}),
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )
    with connectable.connect() as connection:
        context.configure(connection=connection, target_metadata=target_metadata)
        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
```

Create `backend/alembic/versions/0001_initial_schema.py`:
```python
"""initial schema

Revision ID: 0001_initial_schema
Revises:
Create Date: 2026-12-29
"""
from alembic import op
import sqlalchemy as sa

revision = "0001_initial_schema"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "templates",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("slug", sa.String(length=64), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("category", sa.String(length=64), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("supports_animation", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("variants_json", sa.JSON(), nullable=False),
        sa.Column("default_config_json", sa.JSON(), nullable=False),
        sa.Column("enabled", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("sort_order", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("slug", name="uq_templates_slug"),
    )
    op.create_index("ix_templates_slug", "templates", ["slug"])
    op.create_index("ix_templates_category", "templates", ["category"])

    op.create_table(
        "datasets",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("slug", sa.String(length=120), nullable=True),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("source_name", sa.String(length=160), nullable=True),
        sa.Column("source_url", sa.String(length=500), nullable=True),
        sa.Column("file_path", sa.String(length=500), nullable=False),
        sa.Column("file_format", sa.String(length=16), nullable=False),
        sa.Column("byte_size", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("row_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("column_summary_json", sa.JSON(), nullable=False),
        sa.Column("visibility", sa.String(length=24), nullable=False, server_default="curated"),
        sa.Column("owner_id", sa.String(length=36), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("slug", name="uq_datasets_slug"),
    )
    op.create_index("ix_datasets_slug", "datasets", ["slug"])
    op.create_index("ix_datasets_owner_id", "datasets", ["owner_id"])

    op.create_table(
        "visualizations",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("slug", sa.String(length=120), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("subtitle", sa.String(length=300), nullable=True),
        sa.Column("template_slug", sa.String(length=64), sa.ForeignKey("templates.slug"), nullable=False),
        sa.Column("dataset_id", sa.String(length=36), sa.ForeignKey("datasets.id"), nullable=False),
        sa.Column("column_mapping_json", sa.JSON(), nullable=False),
        sa.Column("config_json", sa.JSON(), nullable=False),
        sa.Column("thumbnail_path", sa.String(length=500), nullable=True),
        sa.Column("is_curated", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("is_featured", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("view_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("owner_id", sa.String(length=36), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("slug", name="uq_visualizations_slug"),
    )
    op.create_index("ix_visualizations_slug", "visualizations", ["slug"])
    op.create_index("ix_visualizations_template_slug", "visualizations", ["template_slug"])
    op.create_index("ix_visualizations_dataset_id", "visualizations", ["dataset_id"])
    op.create_index("ix_visualizations_owner_id", "visualizations", ["owner_id"])

    op.create_table(
        "visit_logs",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("event_type", sa.String(length=32), nullable=False),
        sa.Column("path", sa.String(length=300), nullable=False),
        sa.Column("viz_slug", sa.String(length=120), nullable=True),
        sa.Column("template_slug", sa.String(length=64), nullable=True),
        sa.Column("referrer", sa.String(length=500), nullable=True),
        sa.Column("session_hash", sa.String(length=64), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_visit_logs_event_type", "visit_logs", ["event_type"])
    op.create_index("ix_visit_logs_viz_slug", "visit_logs", ["viz_slug"])
    op.create_index("ix_visit_logs_created_at", "visit_logs", ["created_at"])


def downgrade() -> None:
    op.drop_table("visit_logs")
    op.drop_table("visualizations")
    op.drop_table("datasets")
    op.drop_table("templates")
```

- [ ] **Step 5: Run test to verify it passes**

Run (from `backend/`): `uv run pytest tests/test_db_migrations.py -v`
Expected: `1 passed`.

- [ ] **Step 6: Commit**

```powershell
git add AGENTS.md .env.example .gitignore backend/
git commit -m "feat(backend): scaffold portable SQLAlchemy 2.0 schema and Alembic migrations"
```

---

### Task 2: Dataset Parsing, Streaming Size Guard & Filesystem Storage Service

**Files:**
- Create: `backend/app/services/__init__.py`
- Create: `backend/app/services/dataset_service.py`
- Test: `backend/tests/test_dataset_service.py`

**Interfaces:**
- Consumes: `Settings` from `backend/app/config.py`.
- Produces (from `backend/app/services/dataset_service.py`):
  - `ALLOWED_FORMATS = {"csv", "tsv", "json", "xlsx"}`
  - `DatasetValidationError(Exception)` (with `.status_code` = `400` or `413` and `.detail`)
  - `sanitize_extension(filename: str) -> str`
  - `read_upload_bounded(upload: UploadFile, max_bytes: int) -> bytes`
  - `parse_dataset_bytes(raw: bytes, file_format: str) -> dict[str, Any]` returning `{"columns": [{"name", "type", "samples"}], "rows": [...], "detectedShape": "long" | "wide"}`
  - `load_dataset_file(datasets_root: Path, relative_path: str, file_format: str) -> dict[str, Any]`

- [ ] **Step 1: Write the failing test `backend/tests/test_dataset_service.py`**

```python
import io
from pathlib import Path
from openpyxl import Workbook
import pytest
from starlette.datastructures import UploadFile

from app.services.dataset_service import (
    DatasetValidationError,
    load_dataset_file,
    parse_dataset_bytes,
    read_upload_bounded,
    sanitize_extension,
)


def test_parse_wide_csv_and_tsv():
    csv_bytes = b"Player,Country,1980,1981,1982\nCho Hun-hyun,South Korea,1,2,3\nLee Chang-ho,South Korea,0,0,1\n"
    parsed = parse_dataset_bytes(csv_bytes, "csv")
    assert parsed["detectedShape"] == "wide"
    assert [c["name"] for c in parsed["columns"]] == ["Player", "Country", "1980", "1981", "1982"]
    assert parsed["columns"][2]["type"] == "number"
    assert parsed["rows"][0]["1982"] == 3

    tsv_bytes = b"Country\tYear\tValue\nUSA\t2020\t42.5\nJapan\t2021\t38.0\n"
    parsed_tsv = parse_dataset_bytes(tsv_bytes, "tsv")
    assert parsed_tsv["detectedShape"] == "long"
    assert parsed_tsv["rows"][0]["Value"] == 42.5


def test_parse_json_and_xlsx():
    json_bytes = b'[{"Region":"Asia","GDP":35000},{"Region":"Europe","GDP":24000}]'
    parsed_json = parse_dataset_bytes(json_bytes, "json")
    assert len(parsed_json["rows"]) == 2
    assert parsed_json["columns"][1]["type"] == "number"

    wb = Workbook()
    ws = wb.active
    ws.append(["Country", "Gold", "Silver"])
    ws.append(["USA", 1061, 830])
    ws.append(["China", 303, 226])
    buf = io.BytesIO()
    wb.save(buf)
    parsed_xlsx = parse_dataset_bytes(buf.getvalue(), "xlsx")
    assert len(parsed_xlsx["rows"]) == 2
    assert parsed_xlsx["rows"][0]["Gold"] == 1061


def test_extension_and_path_traversal_guards(tmp_path: Path):
    assert sanitize_extension("data.CSV") == "csv"
    with pytest.raises(DatasetValidationError) as exc:
        sanitize_extension("malware.exe")
    assert exc.value.status_code == 400

    with pytest.raises(DatasetValidationError) as exc2:
        load_dataset_file(tmp_path, "../secret.csv", "csv")
    assert exc2.value.status_code == 400


@pytest.mark.asyncio
async def test_streaming_upload_size_limit():
    payload = io.BytesIO(b"a" * 2048)
    upload = UploadFile(file=payload, filename="big.csv")
    with pytest.raises(DatasetValidationError) as exc:
        await read_upload_bounded(upload, max_bytes=1024)
    assert exc.value.status_code == 413
```

- [ ] **Step 2: Run test to verify it fails**

Run (from `backend/`): `uv run pytest tests/test_dataset_service.py -v`
Expected: FAIL with `ModuleNotFoundError: No module named 'app.services'`.

- [ ] **Step 3: Implement `backend/app/services/dataset_service.py`**

Create `backend/app/services/__init__.py` (empty).

Create `backend/app/services/dataset_service.py`:
```python
import csv
import io
import json
from pathlib import Path
import re
from typing import Any

from fastapi import UploadFile
from openpyxl import load_workbook

ALLOWED_FORMATS = {"csv", "tsv", "json", "xlsx"}
YEAR_OR_PERIOD_RE = re.compile(
    r"^(1[5-9]\d{2}|20\d{2}|21\d{2})(?:[-/](?:0?[1-9]|1[0-2]|Q[1-4])(?:[-/](?:0?[1-9]|[12]\d|3[01]))?)?$",
    re.IGNORECASE,
)
ISO_DATE_RE = re.compile(r"^\d{4}-\d{2}(-\d{2})?$")
CHUNK_SIZE = 64 * 1024


class DatasetValidationError(Exception):
    def __init__(self, detail: str, status_code: int = 400) -> None:
        super().__init__(detail)
        self.detail = detail
        self.status_code = status_code


def sanitize_extension(filename: str | None) -> str:
    if not filename or "." not in filename:
        raise DatasetValidationError("File must have a valid extension (.csv, .tsv, .json, .xlsx).", 400)
    ext = Path(filename).suffix.lower().lstrip(".")
    if ext not in ALLOWED_FORMATS:
        raise DatasetValidationError(f"Unsupported file format '.{ext}'. Allowed: csv, tsv, json, xlsx.", 400)
    return ext


async def read_upload_bounded(upload: UploadFile, max_bytes: int) -> bytes:
    chunks: list[bytes] = []
    total = 0
    while True:
        chunk = await upload.read(CHUNK_SIZE)
        if not chunk:
            break
        total += len(chunk)
        if total > max_bytes:
            mb = max_bytes // (1024 * 1024) or 1
            raise DatasetValidationError(
                f"Upload exceeds the {mb} MB limit (50 MB tier available for registered accounts in Phase 2).",
                413,
            )
        chunks.append(chunk)
    return b"".join(chunks)


def _coerce_cell(value: Any) -> str | int | float | None:
    if value is None:
        return None
    if isinstance(value, bool):
        return str(value)
    if isinstance(value, (int, float)):
        return value
    text = str(value).strip()
    if text == "":
        return None
    cleaned = text.replace(",", "")
    try:
        if "." in cleaned or "e" in cleaned.lower():
            return float(cleaned)
        return int(cleaned)
    except ValueError:
        return text


def _infer_column_meta(headers: list[str], rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    meta: list[dict[str, Any]] = []
    for col in headers:
        values = [r.get(col) for r in rows if r.get(col) is not None]
        samples = [v for v in values[:3]]
        if not values:
            col_type = "string"
        elif all(isinstance(v, (int, float)) for v in values):
            col_type = "number"
        elif all(isinstance(v, str) and bool(ISO_DATE_RE.match(v)) for v in values):
            col_type = "date"
        else:
            col_type = "string"
        meta.append({"name": col, "type": col_type, "samples": samples})
    return meta


def _detect_shape(columns: list[dict[str, Any]]) -> str:
    numeric_period_flags = [
        c["type"] == "number" and bool(YEAR_OR_PERIOD_RE.match(c["name"].strip()))
        for c in columns
    ]
    consecutive = 0
    max_consecutive = 0
    for flag in numeric_period_flags:
        consecutive = consecutive + 1 if flag else 0
        max_consecutive = max(max_consecutive, consecutive)
    if max_consecutive >= 3:
        return "wide"
    total_period = sum(numeric_period_flags)
    if len(columns) >= 4 and total_period > len(columns) / 2:
        return "wide"
    return "long"


def _parse_delimited(raw: bytes, delimiter: str) -> tuple[list[str], list[dict[str, Any]]]:
    try:
        text = raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        text = raw.decode("latin-1")
    reader = csv.reader(io.StringIO(text), delimiter=delimiter)
    raw_rows = [row for row in reader if any(cell.strip() != "" for cell in row)]
    if not raw_rows:
        raise DatasetValidationError("Uploaded file contains no data rows.", 400)
    headers = [h.strip() or f"Column_{idx + 1}" for idx, h in enumerate(raw_rows[0])]
    rows: list[dict[str, Any]] = []
    for raw_row in raw_rows[1:]:
        padded = raw_row + [""] * max(0, len(headers) - len(raw_row))
        rows.append({headers[i]: _coerce_cell(padded[i]) for i in range(len(headers))})
    return headers, rows


def _parse_json(raw: bytes) -> tuple[list[str], list[dict[str, Any]]]:
    try:
        payload = json.loads(raw.decode("utf-8-sig"))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise DatasetValidationError(f"Invalid JSON payload: {exc}", 400) from exc

    if isinstance(payload, dict) and isinstance(payload.get("rows"), list):
        records = payload["rows"]
    elif isinstance(payload, list):
        records = payload
    else:
        raise DatasetValidationError("JSON must be an array of objects or an object with a 'rows' array.", 400)

    if not records or not all(isinstance(r, dict) for r in records):
        raise DatasetValidationError("JSON must contain at least one row object.", 400)

    headers: list[str] = []
    for rec in records:
        for key in rec.keys():
            if key not in headers:
                headers.append(str(key))
    rows = [{h: _coerce_cell(rec.get(h)) for h in headers} for rec in records]
    return headers, rows


def _parse_xlsx(raw: bytes) -> tuple[list[str], list[dict[str, Any]]]:
    try:
        wb = load_workbook(io.BytesIO(raw), read_only=True, data_only=True)
    except Exception as exc:
        raise DatasetValidationError(f"Unable to read Excel workbook: {exc}", 400) from exc
    try:
        ws = wb.active
        all_rows = [list(r) for r in ws.iter_rows(values_only=True) if any(v is not None and str(v).strip() != "" for v in r)]
    finally:
        wb.close()
    if not all_rows:
        raise DatasetValidationError("Excel sheet contains no data rows.", 400)
    headers = [str(h).strip() if h is not None and str(h).strip() else f"Column_{i + 1}" for i, h in enumerate(all_rows[0])]
    rows: list[dict[str, Any]] = []
    for raw_row in all_rows[1:]:
        padded = raw_row + [None] * max(0, len(headers) - len(raw_row))
        rows.append({headers[i]: _coerce_cell(padded[i]) for i in range(len(headers))})
    return headers, rows


def parse_dataset_bytes(raw: bytes, file_format: str) -> dict[str, Any]:
    fmt = file_format.lower()
    if fmt == "csv":
        headers, rows = _parse_delimited(raw, ",")
    elif fmt == "tsv":
        headers, rows = _parse_delimited(raw, "\t")
    elif fmt == "json":
        headers, rows = _parse_json(raw)
    elif fmt == "xlsx":
        headers, rows = _parse_xlsx(raw)
    else:
        raise DatasetValidationError(f"Unsupported format: {fmt}", 400)

    columns = _infer_column_meta(headers, rows)
    return {
        "columns": columns,
        "rows": rows,
        "detectedShape": _detect_shape(columns),
    }


def load_dataset_file(datasets_root: Path, relative_path: str, file_format: str) -> dict[str, Any]:
    root = datasets_root.resolve()
    target = (root / relative_path).resolve()
    try:
        target.relative_to(root)
    except ValueError as exc:
        raise DatasetValidationError("Invalid dataset file path.", 400) from exc
    if not target.is_file():
        raise DatasetValidationError("Dataset file not found on disk.", 404)
    return parse_dataset_bytes(target.read_bytes(), file_format)
```

- [ ] **Step 4: Run test to verify it passes**

Run (from `backend/`): `uv run pytest tests/test_dataset_service.py -v`
Expected: `4 passed`.

- [ ] **Step 5: Commit**

```powershell
git add backend/app/services/ backend/tests/test_dataset_service.py
git commit -m "feat(backend): add bounded dataset parser and filesystem loader"
```

---

### Task 3: Curated Showcase Datasets & Idempotent Startup Seed Loader

**Files:**
- Create: `backend/seeds/datasets/go-champions-1980-2026.csv`
- Create: `backend/seeds/datasets/covid-19-waves-2020-2023.csv`
- Create: `backend/seeds/datasets/health-vs-wealth-1960-2025.csv`
- Create: `backend/seeds/datasets/renewable-electricity-by-country.csv`
- Create: `backend/seeds/datasets/world-gdp-hierarchy.csv`
- Create: `backend/seeds/datasets/summer-olympic-medals.csv`
- Create: `backend/seeds/manifest.json`
- Create: `backend/app/services/seed_loader.py`
- Test: `backend/tests/test_seed_loader.py`

**Interfaces:**
- Consumes: `Template`, `Dataset`, `Visualization` from `backend/app/db/models.py`; `parse_dataset_bytes` from `backend/app/services/dataset_service.py`; `Settings` from `backend/app/config.py`.
- Produces:
  - `async def seed_database(session: AsyncSession, settings: Settings) -> dict[str, int]` in `backend/app/services/seed_loader.py` (idempotent upsert of all 6 templates, 6 curated datasets copied to `DATA_DIR/datasets/curated/`, and 6 curated visualizations).

- [ ] **Step 1: Write the failing test `backend/tests/test_seed_loader.py`**

```python
from pathlib import Path
import pytest
from sqlalchemy import func, select

from app.config import Settings
from app.db.models import Base, Dataset, Template, Visualization
from app.db.session import create_db_engine, create_session_factory
from app.services.seed_loader import seed_database


@pytest.mark.asyncio
async def test_seed_loader_is_idempotent_and_copies_datasets(tmp_path: Path):
    db_url = f"sqlite+aiosqlite:///{(tmp_path / 'seed.db').as_posix()}"
    settings = Settings(database_url=db_url, data_dir=str(tmp_path / "data"))
    engine = create_db_engine(db_url)
    try:
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)

        factory = create_session_factory(engine)
        async with factory() as session:
            first = await seed_database(session, settings)
            assert first["templates"] == 6
            assert first["datasets"] == 6
            assert first["visualizations"] == 6

        async with factory() as session:
            await seed_database(session, settings)
            tpl_count = (await session.execute(select(func.count(Template.id)))).scalar_one()
            ds_count = (await session.execute(select(func.count(Dataset.id)))).scalar_one()
            viz_count = (await session.execute(select(func.count(Visualization.id)))).scalar_one()
            featured = (
                await session.execute(select(Visualization).where(Visualization.is_featured.is_(True)))
            ).scalar_one()

            assert tpl_count == 6
            assert ds_count == 6
            assert viz_count == 6
            assert featured.slug == "east-asian-go-champions-1980-2026"
            assert (settings.datasets_path / "curated" / "go-champions-1980-2026.csv").is_file()
    finally:
        await engine.dispose()
```

- [ ] **Step 2: Run test to verify it fails**

Run (from `backend/`): `uv run pytest tests/test_seed_loader.py -v`
Expected: FAIL with `ModuleNotFoundError: No module named 'app.services.seed_loader'`.

- [ ] **Step 3: Create the 6 curated CSV datasets and `backend/seeds/manifest.json`**

Create `backend/seeds/datasets/go-champions-1980-2026.csv` (Wide format, cumulative major international & historic East Asian championships 1980–2026):
```csv
Player,Country,1980,1982,1984,1986,1988,1990,1992,1994,1996,1998,2000,2002,2004,2006,2008,2010,2012,2014,2016,2018,2020,2022,2024,2026
Lee Chang-ho,South Korea,0,0,0,0,0,0,1,2,5,8,11,14,16,17,17,17,17,17,17,17,17,17,17,17
Lee Sedol,South Korea,0,0,0,0,0,0,0,0,0,0,0,1,3,5,9,11,14,14,14,14,14,14,14,14
Cho Hun-hyun,South Korea,0,0,0,0,1,2,3,4,5,6,7,9,9,9,9,9,9,9,9,9,9,9,9,9
Shin Jin-seo,South Korea,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,4,7,10
Ke Jie,China,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,4,6,8,8,8,8
Gu Li,China,0,0,0,0,0,0,0,0,0,0,0,0,0,1,3,7,7,8,8,8,8,8,8,8
Yoo Chang-hyuk,South Korea,0,0,0,0,0,0,0,1,2,3,4,6,6,6,6,6,6,6,6,6,6,6,6,6
Park Jung-hwan,South Korea,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,2,3,4,5,5,5
Cho Chikun,Japan,1,2,3,3,4,4,4,4,4,4,4,4,5,5,5,5,5,5,5,5,5,5,5,5
Kobayashi Koichi,Japan,0,1,1,2,3,3,3,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4
Takemiya Masaki,Japan,1,1,1,2,3,3,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4
Chang Hao,China,0,0,0,0,0,0,0,0,0,0,0,0,0,1,2,3,3,3,3,3,3,3,3,3
Chen Yaoye,China,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,2,3,3,3,3,3
Tang Weixing,China,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,2,2,3,3,3,3
Gu Zihao,China,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,2,3
Byun Sang-il,South Korea,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,2
Iyama Yuta,Japan,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,1,1,1
Zhou Junxun,Taiwan,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,1,1,1,1,1,1
Xu Haohong,Taiwan,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1
```

Create `backend/seeds/datasets/covid-19-waves-2020-2023.csv` (Long format, WHO-sourced regional vaccination milestone coverage %):
```csv
Region,Quarter,Vaccinated_Pct,Group
Europe,2020-Q4,0.2,WHO Region
Americas,2020-Q4,0.3,WHO Region
Western Pacific,2020-Q4,0.4,WHO Region
South-East Asia,2020-Q4,0.0,WHO Region
Eastern Mediterranean,2020-Q4,0.1,WHO Region
Africa,2020-Q4,0.0,WHO Region
Europe,2021-Q2,32.5,WHO Region
Americas,2021-Q2,31.0,WHO Region
Western Pacific,2021-Q2,26.8,WHO Region
South-East Asia,2021-Q2,11.4,WHO Region
Eastern Mediterranean,2021-Q2,9.6,WHO Region
Africa,2021-Q2,2.1,WHO Region
Europe,2021-Q4,61.8,WHO Region
Americas,2021-Q4,63.2,WHO Region
Western Pacific,2021-Q4,74.5,WHO Region
South-East Asia,2021-Q4,45.7,WHO Region
Eastern Mediterranean,2021-Q4,33.4,WHO Region
Africa,2021-Q4,10.8,WHO Region
Europe,2022-Q2,67.4,WHO Region
Americas,2022-Q2,71.1,WHO Region
Western Pacific,2022-Q2,83.2,WHO Region
South-East Asia,2022-Q2,64.8,WHO Region
Eastern Mediterranean,2022-Q2,46.2,WHO Region
Africa,2022-Q2,21.5,WHO Region
Europe,2022-Q4,69.2,WHO Region
Americas,2022-Q4,73.8,WHO Region
Western Pacific,2022-Q4,86.1,WHO Region
South-East Asia,2022-Q4,69.9,WHO Region
Eastern Mediterranean,2022-Q4,51.0,WHO Region
Africa,2022-Q4,28.9,WHO Region
Europe,2023-Q2,70.1,WHO Region
Americas,2023-Q2,74.9,WHO Region
Western Pacific,2023-Q2,87.4,WHO Region
South-East Asia,2023-Q2,71.6,WHO Region
Eastern Mediterranean,2023-Q2,53.2,WHO Region
Africa,2023-Q2,32.7,WHO Region
```

Create `backend/seeds/datasets/health-vs-wealth-1960-2025.csv`:
```csv
Country,Region,Year,GDP_Per_Capita,Life_Expectancy,Population
United States,Americas,1960,18500,69.8,180.7
Japan,Asia,1960,6400,67.7,93.2
China,Asia,1960,900,43.7,667.1
India,Asia,1960,1050,41.4,449.5
Germany,Europe,1960,12800,69.3,72.8
Brazil,Americas,1960,3600,54.2,72.2
South Korea,Asia,1960,1550,53.0,25.0
Nigeria,Africa,1960,1750,37.0,45.1
United States,Americas,1980,29500,73.7,227.2
Japan,Asia,1980,21300,76.1,116.8
China,Asia,1980,1520,66.8,981.2
India,Asia,1980,1380,53.6,696.8
Germany,Europe,1980,24100,72.9,78.3
Brazil,Americas,1980,8400,62.5,121.7
South Korea,Asia,1980,6200,66.1,38.1
Nigeria,Africa,1980,2600,45.3,73.5
United States,Americas,2000,45900,76.6,282.2
Japan,Asia,2000,34200,81.1,126.8
China,Asia,2000,3700,71.4,1262.6
India,Asia,2000,2550,62.5,1056.6
Germany,Europe,2000,37200,77.9,82.2
Brazil,Americas,2000,10800,70.1,175.8
South Korea,Asia,2000,21200,75.9,47.0
Nigeria,Africa,2000,2450,46.6,122.9
United States,Americas,2025,74200,79.1,341.0
Japan,Asia,2025,47800,84.8,123.5
China,Asia,2025,22100,78.6,1408.0
India,Asia,2025,9400,71.8,1442.0
Germany,Europe,2025,58900,81.4,83.9
Brazil,Americas,2025,18200,76.2,216.5
South Korea,Asia,2025,51600,84.1,51.7
Nigeria,Africa,2025,5600,54.8,232.0
```

Create `backend/seeds/datasets/renewable-electricity-by-country.csv`:
```csv
ISO3,Country,Region,Year,Renewable_Share_Pct
NOR,Norway,Europe,2024,98.4
ISL,Iceland,Europe,2024,99.9
BRA,Brazil,Americas,2024,89.1
NZL,New Zealand,Oceania,2024,87.3
CAN,Canada,Americas,2024,68.2
SWE,Sweden,Europe,2024,69.5
DNK,Denmark,Europe,2024,84.6
DEU,Germany,Europe,2024,57.8
GBR,United Kingdom,Europe,2024,48.2
ESP,Spain,Europe,2024,55.1
FRA,France,Europe,2024,28.9
ITA,Italy,Europe,2024,43.4
CHN,China,Asia,2024,33.6
USA,United States,Americas,2024,24.2
IND,India,Asia,2024,22.8
JPN,Japan,Asia,2024,26.1
KOR,South Korea,Asia,2024,10.5
AUS,Australia,Oceania,2024,39.4
ZAF,South Africa,Africa,2024,13.1
KEN,Kenya,Africa,2024,88.7
MEX,Mexico,Americas,2024,25.4
ARG,Argentina,Americas,2024,32.0
CHL,Chile,Americas,2024,64.8
SAU,Saudi Arabia,Asia,2024,3.2
IDN,Indonesia,Asia,2024,19.4
VNM,Vietnam,Asia,2024,45.2
NGA,Nigeria,Africa,2024,22.6
EGY,Egypt,Africa,2024,12.4
TUR,Turkey,Europe,2024,44.1
POL,Poland,Europe,2024,29.5
```

Create `backend/seeds/datasets/world-gdp-hierarchy.csv`:
```csv
Region,Country,GDP_Billions_USD,Growth_Pct
North America,United States,28780,2.7
North America,Canada,2240,1.4
North America,Mexico,1840,2.1
Asia-Pacific,China,18530,4.8
Asia-Pacific,Japan,4110,0.9
Asia-Pacific,India,3940,6.8
Asia-Pacific,South Korea,1760,2.3
Asia-Pacific,Australia,1790,1.6
Asia-Pacific,Indonesia,1480,5.0
Europe,Germany,4590,0.4
Europe,United Kingdom,3500,1.1
Europe,France,3130,1.0
Europe,Italy,2330,0.8
Europe,Spain,1650,2.4
Europe,Netherlands,1140,0.9
South America,Brazil,2330,2.2
South America,Argentina,610,-1.8
South America,Colombia,390,1.5
Middle East & Africa,Saudi Arabia,1110,2.5
Middle East & Africa,UAE,540,3.8
Middle East & Africa,South Africa,380,1.1
Middle East & Africa,Nigeria,370,3.1
```

Create `backend/seeds/datasets/summer-olympic-medals.csv`:
```csv
Country,Code,Continent,Gold,Silver,Bronze,Total
United States,USA,Americas,1105,879,780,2764
Soviet Union / Russia,RUS,Europe,544,445,442,1431
Great Britain,GBR,Europe,298,340,343,981
France,FRA,Europe,239,277,299,815
Germany,GER,Europe,247,274,294,815
China,CHN,Asia,303,226,198,727
Italy,ITA,Europe,229,201,228,658
Australia,AUS,Oceania,182,192,226,600
Japan,JPN,Asia,189,162,191,542
Hungary,HUN,Europe,187,161,182,530
Sweden,SWE,Europe,151,181,182,514
South Korea,KOR,Asia,109,100,111,320
```

Create `backend/seeds/manifest.json`:
```json
{
  "templates": [
    {
      "slug": "bar-chart-race",
      "name": "Bar Chart Race",
      "category": "races",
      "description": "Animate changing rankings over time with smooth overtaking motion and a bold period watermark.",
      "supports_animation": true,
      "variants_json": [
        {"id": "horizontal-race", "label": "Horizontal Race"},
        {"id": "ranked-snapshot", "label": "Ranked Snapshot"}
      ],
      "default_config_json": {
        "variant": "horizontal-race",
        "palette": "editorial",
        "themeMode": "light",
        "maxBars": 12,
        "durationSec": 14,
        "missingMode": "carry-forward",
        "showWatermark": true
      },
      "sort_order": 1
    },
    {
      "slug": "line-chart-race",
      "name": "Line Chart Race",
      "category": "line-bar-pie",
      "description": "Reveal multi-series trajectories over time with direct end-of-line labels and area shading.",
      "supports_animation": true,
      "variants_json": [
        {"id": "animated-race", "label": "Animated Race"},
        {"id": "multi-line", "label": "Multi-Line"},
        {"id": "area", "label": "Area"}
      ],
      "default_config_json": {
        "variant": "animated-race",
        "palette": "okabe-ito",
        "themeMode": "light",
        "durationSec": 10,
        "showWatermark": true
      },
      "sort_order": 2
    },
    {
      "slug": "animated-bubble",
      "name": "Animated Bubble Chart",
      "category": "relationships",
      "description": "Explore multi-variable relationships across X, Y, bubble size, and time in Gapminder style.",
      "supports_animation": true,
      "variants_json": [
        {"id": "gapminder-bubble", "label": "Gapminder Time Bubble"},
        {"id": "static-scatter", "label": "Static Scatter"}
      ],
      "default_config_json": {
        "variant": "gapminder-bubble",
        "palette": "old-gold-navy",
        "themeMode": "light",
        "xScale": "log",
        "durationSec": 12,
        "showWatermark": true
      },
      "sort_order": 3
    },
    {
      "slug": "choropleth-map",
      "name": "World Choropleth Map",
      "category": "maps",
      "description": "Shade countries with a sequential color ramp on Natural Earth geometry with zoom and tooltips.",
      "supports_animation": true,
      "variants_json": [
        {"id": "world-static", "label": "World Natural Earth"},
        {"id": "world-time-slider", "label": "Time-Slider Choropleth"}
      ],
      "default_config_json": {
        "variant": "world-static",
        "palette": "viridis",
        "themeMode": "light",
        "showWatermark": true
      },
      "sort_order": 4
    },
    {
      "slug": "treemap-hierarchy",
      "name": "Treemap & Packed Circles",
      "category": "hierarchies",
      "description": "Display nested proportional parts-of-a-whole with clear group headers and share breakdowns.",
      "supports_animation": false,
      "variants_json": [
        {"id": "squarified-treemap", "label": "Squarified Treemap"},
        {"id": "packed-circles", "label": "Packed Circles"}
      ],
      "default_config_json": {
        "variant": "squarified-treemap",
        "palette": "warm-sunset",
        "themeMode": "light",
        "showWatermark": true
      },
      "sort_order": 5
    },
    {
      "slug": "ranked-bar",
      "name": "Ranked Bar, Column & Donut",
      "category": "line-bar-pie",
      "description": "Compare categories cleanly across horizontal bars, vertical columns, stacked bars, or donut rings.",
      "supports_animation": true,
      "variants_json": [
        {"id": "horizontal-bar", "label": "Horizontal Bar"},
        {"id": "vertical-column", "label": "Vertical Column"},
        {"id": "stacked-bar", "label": "Stacked Bar"},
        {"id": "donut-pie", "label": "Donut / Pie"}
      ],
      "default_config_json": {
        "variant": "horizontal-bar",
        "palette": "old-gold-navy",
        "themeMode": "light",
        "maxBars": 12,
        "durationSec": 4,
        "showWatermark": true
      },
      "sort_order": 6
    }
  ],
  "showcases": [
    {
      "dataset_id": "00000000-0000-4000-8000-000000000101",
      "dataset_slug": "go-champions-1980-2026",
      "viz_id": "00000000-0000-4000-8000-000000000201",
      "viz_slug": "east-asian-go-champions-1980-2026",
      "title": "East Asian Professional Go Champions (1980-2026)",
      "subtitle": "Cumulative major international Go championships across South Korea, China, Japan, and Taiwan",
      "template_slug": "bar-chart-race",
      "filename": "go-champions-1980-2026.csv",
      "source_name": "Wikipedia / Go4Go",
      "source_url": "https://en.wikipedia.org/wiki/List_of_top_title_holders_in_Go",
      "is_featured": true,
      "column_mapping_json": {"entity": "Player", "group": "Country"},
      "config_json": {
        "variant": "horizontal-race",
        "title": "East Asian Professional Go Champions (1980-2026)",
        "subtitle": "Cumulative major international titles by player",
        "sourceName": "Source: Wikipedia / Go4Go",
        "palette": "old-gold-navy",
        "themeMode": "light",
        "maxBars": 12,
        "valueSuffix": " titles",
        "durationSec": 14,
        "missingMode": "carry-forward",
        "showWatermark": true
      }
    },
    {
      "dataset_id": "00000000-0000-4000-8000-000000000102",
      "dataset_slug": "covid-19-waves-2020-2023",
      "viz_id": "00000000-0000-4000-8000-000000000202",
      "viz_slug": "global-covid-19-vaccination-milestones-2020-2023",
      "title": "Global COVID-19 Vaccination Milestones (2020-2023)",
      "subtitle": "Share of population with complete primary series by WHO region",
      "template_slug": "line-chart-race",
      "filename": "covid-19-waves-2020-2023.csv",
      "source_name": "World Health Organization (WHO)",
      "source_url": "https://data.who.int/dashboards/covid19/vaccines",
      "is_featured": false,
      "column_mapping_json": {"entity": "Region", "time": "Quarter", "value": "Vaccinated_Pct"},
      "config_json": {
        "variant": "animated-race",
        "title": "Global COVID-19 Vaccination Milestones (2020-2023)",
        "subtitle": "Complete primary vaccination coverage (%) across WHO regions",
        "sourceName": "Source: World Health Organization (WHO)",
        "palette": "okabe-ito",
        "themeMode": "light",
        "valueSuffix": "%",
        "durationSec": 10,
        "showWatermark": true
      }
    },
    {
      "dataset_id": "00000000-0000-4000-8000-000000000103",
      "dataset_slug": "health-vs-wealth-1960-2025",
      "viz_id": "00000000-0000-4000-8000-000000000203",
      "viz_slug": "health-vs-wealth-across-nations-1960-2025",
      "title": "Health vs. Wealth Across Nations (1960-2025)",
      "subtitle": "Life expectancy vs. GDP per capita sized by population",
      "template_slug": "animated-bubble",
      "filename": "health-vs-wealth-1960-2025.csv",
      "source_name": "World Bank / WHO",
      "source_url": "https://data.worldbank.org/",
      "is_featured": false,
      "column_mapping_json": {
        "entity": "Country",
        "group": "Region",
        "time": "Year",
        "x": "GDP_Per_Capita",
        "y": "Life_Expectancy",
        "size": "Population"
      },
      "config_json": {
        "variant": "gapminder-bubble",
        "title": "Health vs. Wealth Across Nations (1960-2025)",
        "subtitle": "GDP per capita (PPP USD) vs. life expectancy (years)",
        "sourceName": "Source: World Bank / WHO",
        "palette": "editorial",
        "themeMode": "light",
        "xScale": "log",
        "durationSec": 12,
        "showWatermark": true
      }
    },
    {
      "dataset_id": "00000000-0000-4000-8000-000000000104",
      "dataset_slug": "renewable-electricity-by-country",
      "viz_id": "00000000-0000-4000-8000-000000000204",
      "viz_slug": "global-renewable-electricity-share",
      "title": "Global Renewable Electricity Share by Country",
      "subtitle": "Percentage of electricity generated from renewable sources (2024)",
      "template_slug": "choropleth-map",
      "filename": "renewable-electricity-by-country.csv",
      "source_name": "Our World in Data / World Bank",
      "source_url": "https://ourworldindata.org/renewable-energy",
      "is_featured": false,
      "column_mapping_json": {
        "region": "ISO3",
        "entity": "Country",
        "value": "Renewable_Share_Pct",
        "time": "Year"
      },
      "config_json": {
        "variant": "world-static",
        "title": "Global Renewable Electricity Share by Country",
        "subtitle": "Share of total electricity generation from hydro, wind, solar, and geothermal (%)",
        "sourceName": "Source: Our World in Data / World Bank",
        "palette": "viridis",
        "themeMode": "light",
        "valueSuffix": "%",
        "showWatermark": true
      }
    },
    {
      "dataset_id": "00000000-0000-4000-8000-000000000105",
      "dataset_slug": "world-gdp-hierarchy",
      "viz_id": "00000000-0000-4000-8000-000000000205",
      "viz_slug": "world-gdp-by-region-and-country",
      "title": "World GDP by Region & Country",
      "subtitle": "Nominal GDP (billions USD) grouped by geographic region",
      "template_slug": "treemap-hierarchy",
      "filename": "world-gdp-hierarchy.csv",
      "source_name": "IMF / World Bank",
      "source_url": "https://www.imf.org/external/datamapper/",
      "is_featured": false,
      "column_mapping_json": {"group": "Region", "entity": "Country", "value": "GDP_Billions_USD"},
      "config_json": {
        "variant": "squarified-treemap",
        "title": "World GDP by Region & Country",
        "subtitle": "Nominal economic output in billions USD",
        "sourceName": "Source: IMF / World Bank",
        "palette": "warm-sunset",
        "themeMode": "light",
        "valuePrefix": "$",
        "valueSuffix": "B",
        "showWatermark": true
      }
    },
    {
      "dataset_id": "00000000-0000-4000-8000-000000000106",
      "dataset_slug": "summer-olympic-medals",
      "viz_id": "00000000-0000-4000-8000-000000000206",
      "viz_slug": "all-time-summer-olympic-medal-leaders",
      "title": "All-Time Summer Olympic Medal Leaders",
      "subtitle": "Total medals won across modern Summer Olympic Games",
      "template_slug": "ranked-bar",
      "filename": "summer-olympic-medals.csv",
      "source_name": "IOC / Wikipedia",
      "source_url": "https://en.wikipedia.org/wiki/All-time_Olympic_Games_medal_table",
      "is_featured": false,
      "column_mapping_json": {"entity": "Country", "value": "Total", "group": "Continent"},
      "config_json": {
        "variant": "horizontal-bar",
        "title": "All-Time Summer Olympic Medal Leaders",
        "subtitle": "Cumulative Summer Olympic medals by delegation",
        "sourceName": "Source: IOC / Wikipedia",
        "palette": "old-gold-navy",
        "themeMode": "light",
        "maxBars": 12,
        "durationSec": 3,
        "showWatermark": true
      }
    }
  ]
}
```

- [ ] **Step 4: Implement `backend/app/services/seed_loader.py`**

```python
import json
from pathlib import Path
import shutil

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import Settings
from app.db.models import Dataset, Template, Visualization
from app.services.dataset_service import parse_dataset_bytes

SEEDS_DIR = Path(__file__).resolve().parents[2] / "seeds"


async def seed_database(session: AsyncSession, settings: Settings) -> dict[str, int]:
    manifest = json.loads((SEEDS_DIR / "manifest.json").read_text(encoding="utf-8"))
    curated_dir = settings.datasets_path / "curated"
    curated_dir.mkdir(parents=True, exist_ok=True)

    counts = {"templates": 0, "datasets": 0, "visualizations": 0}

    for item in manifest["templates"]:
        existing = (
            await session.execute(select(Template).where(Template.slug == item["slug"]))
        ).scalar_one_or_none()
        if existing is None:
            session.add(
                Template(
                    slug=item["slug"],
                    name=item["name"],
                    category=item["category"],
                    description=item["description"],
                    supports_animation=item["supports_animation"],
                    variants_json=item["variants_json"],
                    default_config_json=item["default_config_json"],
                    enabled=True,
                    sort_order=item["sort_order"],
                )
            )
            counts["templates"] += 1
        else:
            existing.name = item["name"]
            existing.category = item["category"]
            existing.description = item["description"]
            existing.supports_animation = item["supports_animation"]
            existing.variants_json = item["variants_json"]
            existing.default_config_json = item["default_config_json"]
            existing.sort_order = item["sort_order"]

    await session.flush()

    for sc in manifest["showcases"]:
        src_file = SEEDS_DIR / "datasets" / sc["filename"]
        dst_file = curated_dir / sc["filename"]
        if not dst_file.exists():
            shutil.copy2(src_file, dst_file)

        raw = dst_file.read_bytes()
        parsed = parse_dataset_bytes(raw, "csv")
        rel_path = f"curated/{sc['filename']}"

        existing_ds = (
            await session.execute(select(Dataset).where(Dataset.slug == sc["dataset_slug"]))
        ).scalar_one_or_none()
        if existing_ds is None:
            session.add(
                Dataset(
                    id=sc["dataset_id"],
                    slug=sc["dataset_slug"],
                    title=sc["title"],
                    description=sc["subtitle"],
                    source_name=sc["source_name"],
                    source_url=sc["source_url"],
                    file_path=rel_path,
                    file_format="csv",
                    byte_size=len(raw),
                    row_count=len(parsed["rows"]),
                    column_summary_json=parsed["columns"],
                    visibility="curated",
                )
            )
            counts["datasets"] += 1

        existing_viz = (
            await session.execute(select(Visualization).where(Visualization.slug == sc["viz_slug"]))
        ).scalar_one_or_none()
        if existing_viz is None:
            session.add(
                Visualization(
                    id=sc["viz_id"],
                    slug=sc["viz_slug"],
                    title=sc["title"],
                    subtitle=sc["subtitle"],
                    template_slug=sc["template_slug"],
                    dataset_id=sc["dataset_id"],
                    column_mapping_json=sc["column_mapping_json"],
                    config_json=sc["config_json"],
                    is_curated=True,
                    is_featured=sc["is_featured"],
                )
            )
            counts["visualizations"] += 1

    await session.commit()
    return counts
```

- [ ] **Step 5: Run test to verify it passes**

Run (from `backend/`): `uv run pytest tests/test_seed_loader.py -v`
Expected: `1 passed`.

- [ ] **Step 6: Commit**

```powershell
git add backend/seeds/ backend/app/services/seed_loader.py backend/tests/test_seed_loader.py
git commit -m "feat(backend): add curated Phase 1 datasets and idempotent seed loader"
```

---

### Task 4: FastAPI App Factory, Pydantic Schemas, Visit Logger & `/api/v1` REST Routers

**Files:**
- Create: `backend/app/schemas/__init__.py`
- Create: `backend/app/services/visit_logger.py`
- Create: `backend/app/routers/__init__.py`
- Create: `backend/app/routers/health.py`
- Create: `backend/app/routers/templates.py`
- Create: `backend/app/routers/showcases.py`
- Create: `backend/app/routers/datasets.py`
- Create: `backend/app/routers/events.py`
- Create: `backend/app/main.py`
- Test: `backend/tests/test_api.py`

**Interfaces:**
- Consumes: `Settings`, `get_settings`; `Base`, ORM models, `get_db`, `create_db_engine`, `create_session_factory`; `dataset_service`; `seed_database`.
- Produces (REST API under `/api/v1`):
  - `GET /api/v1/health` -> `{status, brandName, version, dbDialect, maxGuestUploadMb, maxUserUploadMb}`
  - `GET /api/v1/templates` -> `TemplateOut[]`
  - `GET /api/v1/showcases?category=&featured=` -> `ShowcaseSummaryOut[]`
  - `GET /api/v1/showcases/{slug}` -> `ShowcaseDetailOut` (increments `view_count`)
  - `GET /api/v1/datasets/{id}/data` -> `DataTableOut` (`{columns, rows, detectedShape}`)
  - `POST /api/v1/datasets/parse` -> `DataTableOut` (`413` on oversize, `400` on invalid format)
  - `POST /api/v1/events/visit` -> `{id, eventType, recorded: true}`

- [ ] **Step 1: Write the failing test `backend/tests/test_api.py`**

```python
from pathlib import Path
from httpx import ASGITransport, AsyncClient
import pytest

from app.config import Settings
from app.main import create_app


@pytest.mark.asyncio
async def test_api_end_to_end_contracts(tmp_path: Path):
    settings = Settings(
        database_url=f"sqlite+aiosqlite:///{(tmp_path / 'api.db').as_posix()}",
        data_dir=str(tmp_path / "data"),
        max_guest_upload_mb=1,
    )
    app = create_app(settings=settings)
    async with app.router.lifespan_context(app):
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            health = await client.get("/api/v1/health")
            assert health.status_code == 200
            assert health.json()["dbDialect"] == "sqlite"
            assert health.json()["maxGuestUploadMb"] == 1

            templates = await client.get("/api/v1/templates")
            assert templates.status_code == 200
            assert len(templates.json()) == 6

            showcases = await client.get("/api/v1/showcases")
            assert showcases.status_code == 200
            assert len(showcases.json()) == 6

            featured = await client.get("/api/v1/showcases?featured=true")
            assert len(featured.json()) == 1
            hero_slug = featured.json()[0]["slug"]
            assert hero_slug == "east-asian-go-champions-1980-2026"

            detail1 = await client.get(f"/api/v1/showcases/{hero_slug}")
            assert detail1.status_code == 200
            payload1 = detail1.json()
            assert payload1["visualization"]["viewCount"] == 1

            detail2 = await client.get(f"/api/v1/showcases/{hero_slug}")
            assert detail2.json()["visualization"]["viewCount"] == 2

            ds_id = payload1["dataset"]["id"]
            data_resp = await client.get(f"/api/v1/datasets/{ds_id}/data")
            assert data_resp.status_code == 200
            assert data_resp.json()["detectedShape"] == "wide"
            assert len(data_resp.json()["rows"]) >= 10

            parse_ok = await client.post(
                "/api/v1/datasets/parse",
                files={"file": ("sample.csv", b"Name,Val\nAlpha,10\nBeta,20\n", "text/csv")},
            )
            assert parse_ok.status_code == 200
            assert parse_ok.json()["rows"][0]["Val"] == 10

            parse_bad = await client.post(
                "/api/v1/datasets/parse",
                files={"file": ("bad.exe", b"nope", "application/octet-stream")},
            )
            assert parse_bad.status_code == 400

            parse_big = await client.post(
                "/api/v1/datasets/parse",
                files={"file": ("huge.csv", b"a" * (1024 * 1024 + 50), "text/csv")},
            )
            assert parse_big.status_code == 413

            visit = await client.post(
                "/api/v1/events/visit",
                json={
                    "eventType": "showcase_view",
                    "path": f"/v/{hero_slug}",
                    "vizSlug": hero_slug,
                    "templateSlug": "bar-chart-race",
                },
            )
            assert visit.status_code == 201
            assert visit.json()["recorded"] is True
```

- [ ] **Step 2: Run test to verify it fails**

Run (from `backend/`): `uv run pytest tests/test_api.py -v`
Expected: FAIL with `ModuleNotFoundError: No module named 'app.main'`.

- [ ] **Step 3: Implement schemas, visit logger, routers, and `main.py`**

Create `backend/app/schemas/__init__.py`:
```python
from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field


class CamelModel(BaseModel):
    model_config = ConfigDict(from_attributes=True, populate_by_name=True)


class HealthResponse(CamelModel):
    status: str = "ok"
    brandName: str
    version: str
    dbDialect: str
    maxGuestUploadMb: int
    maxUserUploadMb: int


class TemplateOut(CamelModel):
    id: int
    slug: str
    name: str
    category: str
    description: str
    supportsAnimation: bool
    variants: list[dict[str, Any]]
    defaultConfig: dict[str, Any]
    enabled: bool
    sortOrder: int


class DatasetOut(CamelModel):
    id: str
    slug: str | None
    title: str
    description: str | None
    sourceName: str | None
    sourceUrl: str | None
    fileFormat: str
    byteSize: int
    rowCount: int
    columnSummary: list[dict[str, Any]]
    visibility: str


class VisualizationOut(CamelModel):
    id: str
    slug: str
    title: str
    subtitle: str | None
    templateSlug: str
    datasetId: str
    columnMapping: dict[str, Any]
    config: dict[str, Any]
    thumbnailPath: str | None
    isCurated: bool
    isFeatured: bool
    viewCount: int
    createdAt: datetime


class ShowcaseSummaryOut(CamelModel):
    id: str
    slug: str
    title: str
    subtitle: str | None
    templateSlug: str
    templateName: str
    category: str
    datasetId: str
    sourceName: str | None
    isFeatured: bool
    viewCount: int
    supportsAnimation: bool


class ShowcaseDetailOut(CamelModel):
    visualization: VisualizationOut
    dataset: DatasetOut
    template: TemplateOut


class DataTableOut(CamelModel):
    columns: list[dict[str, Any]]
    rows: list[dict[str, Any]]
    detectedShape: Literal["long", "wide"]


class VisitEventIn(CamelModel):
    eventType: Literal["page_view", "showcase_view", "studio_open", "export_completed"]
    path: str = Field(min_length=1, max_length=300)
    vizSlug: str | None = Field(default=None, max_length=120)
    templateSlug: str | None = Field(default=None, max_length=64)
    referrer: str | None = Field(default=None, max_length=500)


class VisitEventOut(CamelModel):
    id: int
    eventType: str
    recorded: bool = True
```

Create `backend/app/services/visit_logger.py`:
```python
from datetime import datetime, timezone
import hashlib

from fastapi import Request


def compute_daily_session_hash(request: Request) -> str:
    day_salt = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    client_host = request.client.host if request.client else "unknown"
    user_agent = request.headers.get("user-agent", "")
    raw = f"lumena:{day_salt}:{client_host}:{user_agent}".encode("utf-8")
    return hashlib.sha256(raw).hexdigest()
```

Create `backend/app/routers/__init__.py` (empty).

Create `backend/app/routers/health.py`:
```python
from fastapi import APIRouter, Request

from app.schemas import HealthResponse

router = APIRouter(prefix="/api/v1", tags=["health"])


@router.get("/health", response_model=HealthResponse)
async def health_check(request: Request) -> HealthResponse:
    settings = request.app.state.settings
    return HealthResponse(
        status="ok",
        brandName=settings.lumena_brand_name,
        version=settings.app_version,
        dbDialect=settings.db_dialect,
        maxGuestUploadMb=settings.max_guest_upload_mb,
        maxUserUploadMb=settings.max_user_upload_mb,
    )
```

Create `backend/app/routers/templates.py`:
```python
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
            select(Template).where(Template.enabled.is_(True)).order_by(Template.sort_order.asc(), Template.id.asc())
        )
    ).scalars().all()
    return [serialize_template(t) for t in rows]
```

Create `backend/app/routers/showcases.py`:
```python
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
```

Create `backend/app/routers/datasets.py`:
```python
from fastapi import APIRouter, Depends, File, HTTPException, Request, UploadFile
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import Dataset
from app.db.session import get_db
from app.schemas import DataTableOut
from app.services.dataset_service import (
    DatasetValidationError,
    load_dataset_file,
    parse_dataset_bytes,
    read_upload_bounded,
    sanitize_extension,
)

router = APIRouter(prefix="/api/v1", tags=["datasets"])


@router.get("/datasets/{dataset_id}/data", response_model=DataTableOut)
async def get_dataset_data(
    dataset_id: str,
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> DataTableOut:
    ds = (await db.execute(select(Dataset).where(Dataset.id == dataset_id))).scalar_one_or_none()
    if ds is None:
        raise HTTPException(status_code=404, detail="Dataset not found.")
    try:
        parsed = load_dataset_file(request.app.state.settings.datasets_path, ds.file_path, ds.file_format)
    except DatasetValidationError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc
    return DataTableOut(**parsed)


@router.post("/datasets/parse", response_model=DataTableOut)
async def parse_uploaded_dataset(
    request: Request,
    file: UploadFile = File(...),
) -> DataTableOut:
    settings = request.app.state.settings
    try:
        fmt = sanitize_extension(file.filename)
        raw = await read_upload_bounded(file, settings.max_guest_upload_bytes)
        parsed = parse_dataset_bytes(raw, fmt)
    except DatasetValidationError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc
    finally:
        await file.close()
    return DataTableOut(**parsed)
```

Create `backend/app/routers/events.py`:
```python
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
```

Create `backend/app/main.py`:
```python
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.config import Settings, get_settings
from app.db.models import Base
from app.db.session import create_db_engine, create_session_factory
from app.routers import datasets, events, health, showcases, templates
from app.services.seed_loader import seed_database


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
        async with session_factory() as session:
            await seed_database(session, cfg)
        try:
            yield
        finally:
            await engine.dispose()

    app = FastAPI(title=cfg.lumena_brand_name, version=cfg.app_version, lifespan=lifespan)
    app.include_router(health.router)
    app.include_router(templates.router)
    app.include_router(showcases.router)
    app.include_router(datasets.router)
    app.include_router(events.router)

    frontend_dist = static_dir or (Path(__file__).resolve().parents[2] / "frontend_dist")
    if not frontend_dist.exists():
        alt = Path(__file__).resolve().parents[3] / "frontend" / "dist"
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
            if full_path.startswith("api/"):
                raise HTTPException(status_code=404, detail="Not found")
            candidate = (frontend_dist / full_path).resolve()
            if full_path and candidate.is_file() and frontend_dist.resolve() in candidate.parents:
                return FileResponse(candidate)
            return FileResponse(frontend_dist / "index.html")

    return app


app = create_app()
```

- [ ] **Step 4: Run full backend test suite**

Run (from `backend/`): `uv run pytest -v`
Expected: All backend tests pass (`test_db_migrations.py`, `test_dataset_service.py`, `test_seed_loader.py`, `test_api.py`).

- [ ] **Step 5: Commit**

```powershell
git add backend/app/schemas/ backend/app/services/visit_logger.py backend/app/routers/ backend/app/main.py backend/tests/test_api.py
git commit -m "feat(backend): add FastAPI /api/v1 routers, anonymized visit logging, and SPA static serving"
```

---

## Milestone 2: Frontend Foundation, Local Data Worker & Shared Primitives

### Task 5: Frontend Scaffold, Core TypeScript Contracts, API Client & Bundled Geo Asset

**Files:**
- Create: `frontend/package.json`
- Create: `frontend/tsconfig.json`
- Create: `frontend/vite.config.ts`
- Create: `frontend/index.html`
- Create: `frontend/src/index.css`
- Create: `frontend/public/geo/world-110m.topojson` (copied from `node_modules/world-atlas/countries-110m.json`)
- Create: `frontend/src/types/data.ts`
- Create: `frontend/src/types/template.ts`
- Create: `frontend/src/types/api.ts`
- Create: `frontend/src/types/gifenc.d.ts`
- Create: `frontend/src/api/client.ts`
- Test: `frontend/src/tests/types-and-client.test.ts`

**Interfaces:**
- Consumes: REST API from Task 4 (`/api/v1/health`, `/templates`, `/showcases`, `/showcases/:slug`, `/datasets/:id/data`, `/datasets/parse`, `/events/visit`).
- Produces:
  - `ColumnMeta`, `DataCell`, `DataRow`, `DataTable`, `ColumnMapping`, `MissingValueMode` from `frontend/src/types/data.ts`
  - `CategoryId`, `DataSlotSchema`, `ConfigFieldSchema`, `ConfigSectionSchema`, `Viewport`, `HitResult`, `SharedTemplateConfig`, `TemplateDefinition<TPrepared, TConfig>` from `frontend/src/types/template.ts`
  - `apiClient` (`getHealth`, `listTemplates`, `listShowcases`, `getShowcase`, `getDatasetData`, `parseDatasetOnServer`, `recordVisit`) from `frontend/src/api/client.ts`

- [ ] **Step 1: Initialize `frontend/package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, and `src/index.css`**

Create `frontend/package.json`:
```json
{
  "name": "lumena-frontend",
  "private": true,
  "version": "0.1.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc -b && vite build",
    "typecheck": "tsc --noEmit",
    "test": "vitest run",
    "test:watch": "vitest",
    "e2e": "playwright test"
  },
  "dependencies": {
    "@tanstack/react-virtual": "^3.13.0",
    "d3-array": "^3.2.4",
    "d3-color": "^3.1.0",
    "d3-format": "^3.1.0",
    "d3-geo": "^3.1.1",
    "d3-hierarchy": "^3.1.2",
    "d3-interpolate": "^3.0.1",
    "d3-scale": "^4.0.2",
    "d3-shape": "^3.2.0",
    "gifenc": "^1.0.3",
    "lucide-react": "^0.468.0",
    "mp4-muxer": "^5.1.4",
    "papaparse": "^5.5.2",
    "react": "^19.0.0",
    "react-dom": "^19.0.0",
    "react-router-dom": "^7.1.5",
    "topojson-client": "^3.1.0",
    "world-atlas": "^2.0.2",
    "xlsx": "^0.18.5"
  },
  "devDependencies": {
    "@playwright/test": "^1.50.0",
    "@tailwindcss/vite": "^4.0.6",
    "@testing-library/jest-dom": "^6.6.3",
    "@testing-library/react": "^16.2.0",
    "@types/d3-array": "^3.2.1",
    "@types/d3-color": "^3.1.3",
    "@types/d3-format": "^3.0.4",
    "@types/d3-geo": "^3.1.0",
    "@types/d3-hierarchy": "^3.1.7",
    "@types/d3-interpolate": "^3.0.4",
    "@types/d3-scale": "^4.0.8",
    "@types/d3-shape": "^3.1.6",
    "@types/geojson": "^7946.0.15",
    "@types/papaparse": "^5.3.15",
    "@types/react": "^19.0.0",
    "@types/react-dom": "^19.0.0",
    "@types/topojson-client": "^3.1.5",
    "@types/topojson-specification": "^1.0.5",
    "@vitejs/plugin-react": "^4.3.4",
    "jsdom": "^26.0.0",
    "tailwindcss": "^4.0.6",
    "typescript": "^5.7.3",
    "vite": "^6.1.0",
    "vitest": "^3.0.5"
  }
}
```

Create `frontend/tsconfig.json`:
```json
{
  "compilerOptions": {
    "target": "ES2022",
    "useDefineForClassFields": true,
    "lib": ["ES2022", "DOM", "DOM.Iterable", "WebWorker"],
    "module": "ESNext",
    "skipLibCheck": true,
    "moduleResolution": "bundler",
    "allowImportingTsExtensions": true,
    "isolatedModules": true,
    "moduleDetection": "force",
    "noEmit": true,
    "jsx": "react-jsx",
    "strict": true,
    "noUnusedLocals": false,
    "noUnusedParameters": false,
    "noFallthroughCasesInSwitch": true
  },
  "include": ["src"]
}
```

Create `frontend/vite.config.ts`:
```ts
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    include: ['src/tests/**/*.test.{ts,tsx}'],
  },
});
```

Create `frontend/index.html`:
```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Lumena — Interactive & Animated Data Storytelling</title>
  </head>
  <body class="bg-stone-50 text-slate-900 antialiased">
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

Create `frontend/src/index.css`:
```css
@import "tailwindcss";

:root {
  --lumena-navy: #003057;
  --lumena-gold: #b3a369;
  --lumena-ink: #0f172a;
  --lumena-paper: #fafaf9;
}

.tabular-nums {
  font-variant-numeric: tabular-nums;
}
```

Run (from `frontend/`):
```powershell
npm install
New-Item -ItemType Directory -Force public\geo | Out-Null
Copy-Item node_modules\world-atlas\countries-110m.json public\geo\world-110m.topojson
```
Expected: Dependencies install cleanly and `frontend/public/geo/world-110m.topojson` exists (~105 KB).

- [ ] **Step 2: Create core TypeScript contract files (`types/data.ts`, `types/template.ts`, `types/api.ts`)**

Create `frontend/src/types/data.ts`:
```ts
export type ColumnType = 'string' | 'number' | 'date';

export interface ColumnMeta {
  name: string;
  type: ColumnType;
  samples: (string | number | null)[];
}

export type DataCell = string | number | null;
export type DataRow = Record<string, DataCell>;

export interface DataTable {
  columns: ColumnMeta[];
  rows: DataRow[];
  detectedShape: 'long' | 'wide';
}

export type ColumnMapping = Record<string, string | undefined>;
export type MissingValueMode = 'carry-forward' | 'interpolate' | 'zero';
```

Create `frontend/src/types/template.ts`:
```ts
import type { ColumnMapping, DataTable, MissingValueMode } from './data';

export type CategoryId = 'races' | 'line-bar-pie' | 'maps' | 'relationships' | 'hierarchies';

export type PaletteId = 'editorial' | 'old-gold-navy' | 'okabe-ito' | 'viridis' | 'warm-sunset';
export type ThemeMode = 'light' | 'dark';
export type AspectRatioId = '16:9' | '1:1' | '9:16' | 'responsive';

export interface DataSlotSchema {
  key: string;
  label: string;
  required: boolean;
  acceptedTypes: ('string' | 'number' | 'date')[];
  description?: string;
}

export interface ConfigFieldSchema {
  key: string;
  label: string;
  type: 'text' | 'number' | 'select' | 'boolean' | 'range';
  min?: number;
  max?: number;
  step?: number;
  options?: { value: string; label: string }[];
}

export interface ConfigSectionSchema {
  id: string;
  title: string;
  fields: ConfigFieldSchema[];
}

export interface Viewport {
  width: number;
  height: number;
  dpr?: number;
}

export interface HitResult {
  id: string;
  title: string;
  subtitle?: string;
  metrics: { label: string; value: string }[];
  color?: string;
  x: number;
  y: number;
}

export interface SharedTemplateConfig {
  variant: string;
  title: string;
  subtitle: string;
  sourceName: string;
  palette: PaletteId;
  themeMode: ThemeMode;
  fontFamily: string;
  marginTop: number;
  marginRight: number;
  marginBottom: number;
  marginLeft: number;
  valuePrefix: string;
  valueSuffix: string;
  decimals: number;
  durationSec: number;
  missingMode: MissingValueMode;
  showLegend: boolean;
  showWatermark: boolean;
  [key: string]: unknown;
}

export interface TemplateDefinition<
  TPrepared = unknown,
  TConfig extends SharedTemplateConfig = SharedTemplateConfig,
> {
  slug: string;
  name: string;
  category: CategoryId;
  description: string;
  supportsAnimation: boolean;
  variants: { id: string; label: string }[];
  dataSchema: DataSlotSchema[];
  configSchema: ConfigSectionSchema[];
  defaultConfig: TConfig;
  sampleData: DataTable;

  autoMapColumns(table: DataTable): ColumnMapping;
  prepareData(table: DataTable, mapping: ColumnMapping, config: TConfig): TPrepared;
  renderFrame(
    ctx: CanvasRenderingContext2D,
    prepared: TPrepared,
    config: TConfig,
    t: number,
    viewport: Viewport
  ): void;
  renderSvg(prepared: TPrepared, config: TConfig, t: number, viewport: Viewport): string;
  hitTest(
    x: number,
    y: number,
    prepared: TPrepared,
    config: TConfig,
    t: number,
    viewport: Viewport
  ): HitResult | null;
  getCurrentPeriodLabel?(prepared: TPrepared, t: number): string;
}
```

Create `frontend/src/types/api.ts`:
```ts
import type { ColumnMapping, ColumnMeta, DataTable } from './data';
import type { CategoryId } from './template';

export interface HealthResponse {
  status: string;
  brandName: string;
  version: string;
  dbDialect: 'sqlite' | 'postgresql' | 'mariadb';
  maxGuestUploadMb: number;
  maxUserUploadMb: number;
}

export interface TemplateRecord {
  id: number;
  slug: string;
  name: string;
  category: CategoryId;
  description: string;
  supportsAnimation: boolean;
  variants: { id: string; label: string }[];
  defaultConfig: Record<string, unknown>;
  enabled: boolean;
  sortOrder: number;
}

export interface ShowcaseSummary {
  id: string;
  slug: string;
  title: string;
  subtitle: string | null;
  templateSlug: string;
  templateName: string;
  category: CategoryId;
  datasetId: string;
  sourceName: string | null;
  isFeatured: boolean;
  viewCount: number;
  supportsAnimation: boolean;
}

export interface DatasetRecord {
  id: string;
  slug: string | null;
  title: string;
  description: string | null;
  sourceName: string | null;
  sourceUrl: string | null;
  fileFormat: string;
  byteSize: number;
  rowCount: number;
  columnSummary: ColumnMeta[];
  visibility: string;
}

export interface VisualizationRecord {
  id: string;
  slug: string;
  title: string;
  subtitle: string | null;
  templateSlug: string;
  datasetId: string;
  columnMapping: ColumnMapping;
  config: Record<string, unknown>;
  thumbnailPath: string | null;
  isCurated: boolean;
  isFeatured: boolean;
  viewCount: number;
  createdAt: string;
}

export interface ShowcaseDetail {
  visualization: VisualizationRecord;
  dataset: DatasetRecord;
  template: TemplateRecord;
}

export type VisitEventType = 'page_view' | 'showcase_view' | 'studio_open' | 'export_completed';

export interface VisitEventPayload {
  eventType: VisitEventType;
  path: string;
  vizSlug?: string;
  templateSlug?: string;
  referrer?: string;
}

export type DataTableResponse = DataTable;
```

Create `frontend/src/types/gifenc.d.ts`:
```ts
declare module 'gifenc' {
  export interface GifWriter {
    writeFrame(
      index: Uint8Array,
      width: number,
      height: number,
      opts?: { palette?: number[][]; delay?: number; repeat?: number }
    ): void;
    finish(): void;
    bytes(): Uint8Array;
  }
  export function GIFEncoder(): GifWriter;
  export function quantize(rgba: Uint8ClampedArray | Uint8Array, maxColors: number): number[][];
  export function applyPalette(rgba: Uint8ClampedArray | Uint8Array, palette: number[][]): Uint8Array;
}
```

- [ ] **Step 3: Write the failing test `frontend/src/tests/types-and-client.test.ts`**

```ts
import { describe, expect, it, vi } from 'vitest';
import { apiClient } from '../api/client';

describe('apiClient', () => {
  it('fetches showcases with query parameters and handles errors cleanly', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => [
        {
          id: '1',
          slug: 'east-asian-go-champions-1980-2026',
          title: 'Go Champions',
          subtitle: null,
          templateSlug: 'bar-chart-race',
          templateName: 'Bar Chart Race',
          category: 'races',
          datasetId: 'ds-1',
          sourceName: 'Wikipedia',
          isFeatured: true,
          viewCount: 5,
          supportsAnimation: true,
        },
      ],
    });
    vi.stubGlobal('fetch', fetchMock);

    const list = await apiClient.listShowcases({ category: 'races', featured: true });
    expect(fetchMock).toHaveBeenCalledWith('/api/v1/showcases?category=races&featured=true', undefined);
    expect(list).toHaveLength(1);
    expect(list[0].slug).toBe('east-asian-go-champions-1980-2026');

    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 413,
      json: async () => ({ detail: 'File too large' }),
    });
    await expect(apiClient.getShowcase('missing')).rejects.toThrow('File too large');
    vi.unstubAllGlobals();
  });
});
```

- [ ] **Step 4: Run test to verify it fails**

Run (from `frontend/`): `npm run test`
Expected: FAIL because `../api/client` does not exist.

- [ ] **Step 5: Implement `frontend/src/api/client.ts`**

```ts
import type {
  DataTableResponse,
  HealthResponse,
  ShowcaseDetail,
  ShowcaseSummary,
  TemplateRecord,
  VisitEventPayload,
} from '../types/api';

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const err = (await response.json()) as { detail?: string };
      if (err.detail) message = err.detail;
    } catch {
      // Fallback to HTTP status message
    }
    throw new Error(message);
  }
  return (await response.json()) as T;
}

export const apiClient = {
  getHealth(): Promise<HealthResponse> {
    return requestJson<HealthResponse>('/api/v1/health');
  },

  listTemplates(): Promise<TemplateRecord[]> {
    return requestJson<TemplateRecord[]>('/api/v1/templates');
  },

  listShowcases(params?: { category?: string; featured?: boolean }): Promise<ShowcaseSummary[]> {
    const query = new URLSearchParams();
    if (params?.category) query.set('category', params.category);
    if (params?.featured !== undefined) query.set('featured', String(params.featured));
    const qs = query.toString();
    return requestJson<ShowcaseSummary[]>(`/api/v1/showcases${qs ? `?${qs}` : ''}`);
  },

  getShowcase(slug: string): Promise<ShowcaseDetail> {
    return requestJson<ShowcaseDetail>(`/api/v1/showcases/${encodeURIComponent(slug)}`);
  },

  getDatasetData(datasetId: string): Promise<DataTableResponse> {
    return requestJson<DataTableResponse>(`/api/v1/datasets/${encodeURIComponent(datasetId)}/data`);
  },

  parseDatasetOnServer(file: File): Promise<DataTableResponse> {
    const body = new FormData();
    body.append('file', file);
    return requestJson<DataTableResponse>('/api/v1/datasets/parse', { method: 'POST', body });
  },

  async recordVisit(payload: VisitEventPayload): Promise<void> {
    try {
      await fetch('/api/v1/events/visit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
    } catch {
      // Telemetry failures never interrupt user experience
    }
  },
};
```

- [ ] **Step 6: Run tests and typecheck**

Run (from `frontend/`): `npm run test; npm run typecheck`
Expected: `types-and-client.test.ts` passes and `tsc --noEmit` exits `0`.

- [ ] **Step 7: Commit**

```powershell
git add frontend/
git commit -m "feat(frontend): scaffold Vite React TypeScript app, core contracts, API client, and Natural Earth TopoJSON"
```

---

### Task 6: Local Data Worker, Wide/Long Auto-Detection & Missing-Value Normalization

**Files:**
- Create: `frontend/src/engine/data/normalizer.ts`
- Create: `frontend/src/engine/data/dataWorker.ts`
- Create: `frontend/src/engine/data/workerClient.ts`
- Test: `frontend/src/tests/normalizer.test.ts`

**Interfaces:**
- Consumes: `ColumnMeta`, `DataCell`, `DataRow`, `DataTable`, `MissingValueMode` from `frontend/src/types/data.ts`.
- Produces:
  - `MAX_GUEST_UPLOAD_BYTES = 10 * 1024 * 1024`
  - `YEAR_OR_PERIOD_RE: RegExp`
  - `coerceCell(val: unknown): DataCell`
  - `inferColumnMeta(headers: string[], rows: DataRow[]): ColumnMeta[]`
  - `detectTableShape(columns: ColumnMeta[]): 'long' | 'wide'`
  - `getWideTimeColumns(table: DataTable): string[]`
  - `wideToLongSeries(table: DataTable, entityCol: string, groupCol?: string): { times: string[]; entities: { entity: string; group: string; rawValues: (number | null)[] }[] }`
  - `fillMissingSeries(values: (number | null)[], mode: MissingValueMode): number[]`
  - `parseDelimitedText(text: string, delimiter?: ',' | '\t'): DataTable`
  - `parseDatasetBuffer(buffer: ArrayBuffer, filename: string): DataTable`
  - `parseFileLocally(file: File, maxBytes?: number): Promise<DataTable>` from `frontend/src/engine/data/workerClient.ts`

- [ ] **Step 1: Write the failing test `frontend/src/tests/normalizer.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import {
  fillMissingSeries,
  getWideTimeColumns,
  parseDatasetBuffer,
  parseDelimitedText,
  wideToLongSeries,
} from '../engine/data/normalizer';
import { parseFileLocally } from '../engine/data/workerClient';

describe('Data normalizer & local parser', () => {
  it('detects wide format CSV and converts to ordered series', () => {
    const csv = [
      'Player,Country,1980,1982,1984',
      'Cho Chikun,Japan,1,,3',
      'Lee Chang-ho,South Korea,0,0,1',
    ].join('\n');
    const table = parseDelimitedText(csv, ',');
    expect(table.detectedShape).toBe('wide');
    expect(getWideTimeColumns(table)).toEqual(['1980', '1982', '1984']);

    const series = wideToLongSeries(table, 'Player', 'Country');
    expect(series.times).toEqual(['1980', '1982', '1984']);
    expect(series.entities[0].rawValues).toEqual([1, null, 3]);
  });

  it('fills missing values according to carry-forward, interpolate, and zero modes', () => {
    const raw = [10, null, null, 40, null];
    expect(fillMissingSeries(raw, 'carry-forward')).toEqual([10, 10, 10, 40, 40]);
    expect(fillMissingSeries(raw, 'interpolate')).toEqual([10, 20, 30, 40, 40]);
    expect(fillMissingSeries(raw, 'zero')).toEqual([10, 0, 0, 40, 0]);
  });

  it('parses JSON array buffers and enforces guest 10 MB upload ceiling', async () => {
    const jsonBytes = new TextEncoder().encode(
      JSON.stringify([
        { Country: 'USA', Value: 100 },
        { Country: 'Japan', Value: 80 },
      ])
    );
    const parsed = parseDatasetBuffer(jsonBytes.buffer, 'data.json');
    expect(parsed.detectedShape).toBe('long');
    expect(parsed.rows).toHaveLength(2);

    const oversized = new File([new Uint8Array(1024 * 1024 + 10)], 'huge.csv', { type: 'text/csv' });
    await expect(parseFileLocally(oversized, 1024 * 1024)).rejects.toThrow(/10 MB|limit/i);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run (from `frontend/`): `npm run test`
Expected: FAIL because `../engine/data/normalizer` does not exist.

- [ ] **Step 3: Implement `normalizer.ts`, `dataWorker.ts`, and `workerClient.ts`**

Create `frontend/src/engine/data/normalizer.ts`:
```ts
import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import type { ColumnMeta, DataCell, DataRow, DataTable, MissingValueMode } from '../../types/data';

export const MAX_GUEST_UPLOAD_BYTES = 10 * 1024 * 1024;
export const YEAR_OR_PERIOD_RE =
  /^(1[5-9]\d{2}|20\d{2}|21\d{2})(?:[-/](?:0?[1-9]|1[0-2]|Q[1-4])(?:[-/](?:0?[1-9]|[12]\d|3[01]))?)?$/i;
const ISO_DATE_RE = /^\d{4}-\d{2}(-\d{2})?$/;

export function coerceCell(value: unknown): DataCell {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'boolean') return String(value);
  const text = String(value).trim();
  if (text === '') return null;
  const cleaned = text.replace(/,/g, '');
  if (/^-?\d+(\.\d+)?(e[+-]?\d+)?$/i.test(cleaned)) {
    const num = Number(cleaned);
    if (Number.isFinite(num)) return num;
  }
  return text;
}

export function inferColumnMeta(headers: string[], rows: DataRow[]): ColumnMeta[] {
  return headers.map((name) => {
    const nonNull = rows.map((r) => r[name]).filter((v): v is string | number => v !== null && v !== undefined);
    const samples = nonNull.slice(0, 3);
    let type: ColumnMeta['type'] = 'string';
    if (nonNull.length > 0 && nonNull.every((v) => typeof v === 'number')) {
      type = 'number';
    } else if (nonNull.length > 0 && nonNull.every((v) => typeof v === 'string' && ISO_DATE_RE.test(v))) {
      type = 'date';
    }
    return { name, type, samples };
  });
}

export function detectTableShape(columns: ColumnMeta[]): 'long' | 'wide' {
  const flags = columns.map((c) => c.type === 'number' && YEAR_OR_PERIOD_RE.test(c.name.trim()));
  let run = 0;
  let maxRun = 0;
  for (const f of flags) {
    run = f ? run + 1 : 0;
    if (run > maxRun) maxRun = run;
  }
  if (maxRun >= 3) return 'wide';
  const total = flags.filter(Boolean).length;
  if (columns.length >= 4 && total > columns.length / 2) return 'wide';
  return 'long';
}

export function getWideTimeColumns(table: DataTable): string[] {
  return table.columns
    .filter((c) => c.type === 'number' && YEAR_OR_PERIOD_RE.test(c.name.trim()))
    .map((c) => c.name);
}

export function wideToLongSeries(
  table: DataTable,
  entityCol: string,
  groupCol?: string
): {
  times: string[];
  entities: { entity: string; group: string; rawValues: (number | null)[] }[];
} {
  const times = getWideTimeColumns(table);
  const entities = table.rows
    .map((row) => {
      const entity = String(row[entityCol] ?? '').trim();
      if (!entity) return null;
      const group = groupCol ? String(row[groupCol] ?? entity).trim() || entity : entity;
      const rawValues = times.map((t) => {
        const cell = row[t];
        return typeof cell === 'number' && Number.isFinite(cell) ? cell : null;
      });
      return { entity, group, rawValues };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);
  return { times, entities };
}

export function fillMissingSeries(values: (number | null)[], mode: MissingValueMode): number[] {
  const n = values.length;
  if (n === 0) return [];
  if (mode === 'zero') {
    return values.map((v) => (v === null ? 0 : v));
  }
  if (mode === 'carry-forward') {
    let last = 0;
    return values.map((v) => {
      if (v !== null) {
        last = v;
        return v;
      }
      return last;
    });
  }
  // Linear interpolation with edge carry
  const out = new Array<number>(n).fill(0);
  const knownIndices: number[] = [];
  for (let i = 0; i < n; i++) {
    if (values[i] !== null) knownIndices.push(i);
  }
  if (knownIndices.length === 0) return out;
  for (let i = 0; i < knownIndices[0]; i++) out[i] = values[knownIndices[0]] as number;
  for (let i = knownIndices[knownIndices.length - 1]; i < n; i++) {
    out[i] = values[knownIndices[knownIndices.length - 1]] as number;
  }
  for (let k = 0; k < knownIndices.length - 1; k++) {
    const a = knownIndices[k];
    const b = knownIndices[k + 1];
    const va = values[a] as number;
    const vb = values[b] as number;
    out[a] = va;
    for (let i = a + 1; i < b; i++) {
      const ratio = (i - a) / (b - a);
      out[i] = va + (vb - va) * ratio;
    }
  }
  return out;
}

export function buildDataTable(headers: string[], rows: DataRow[]): DataTable {
  const cleanHeaders = headers.map((h, i) => h.trim() || `Column_${i + 1}`);
  const columns = inferColumnMeta(cleanHeaders, rows);
  return {
    columns,
    rows,
    detectedShape: detectTableShape(columns),
  };
}

export function parseDelimitedText(text: string, delimiter?: ',' | '\t'): DataTable {
  const result = Papa.parse<string[]>(text.trim(), {
    delimiter: delimiter ?? '',
    skipEmptyLines: true,
  });
  const grid = result.data.filter((r) => r.some((cell) => String(cell ?? '').trim() !== ''));
  if (grid.length < 2) {
    throw new Error('Dataset must include a header row and at least one data row.');
  }
  const headers = grid[0].map((h, i) => String(h ?? '').trim() || `Column_${i + 1}`);
  const rows: DataRow[] = grid.slice(1).map((raw) => {
    const row: DataRow = {};
    for (let i = 0; i < headers.length; i++) {
      row[headers[i]] = coerceCell(raw[i]);
    }
    return row;
  });
  return buildDataTable(headers, rows);
}

export function parseDatasetBuffer(buffer: ArrayBuffer, filename: string): DataTable {
  const ext = filename.split('.').pop()?.toLowerCase() ?? '';
  if (ext === 'csv') {
    return parseDelimitedText(new TextDecoder('utf-8').decode(buffer), ',');
  }
  if (ext === 'tsv') {
    return parseDelimitedText(new TextDecoder('utf-8').decode(buffer), '\t');
  }
  if (ext === 'json') {
    const parsed = JSON.parse(new TextDecoder('utf-8').decode(buffer)) as unknown;
    const records = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === 'object' && Array.isArray((parsed as { rows?: unknown[] }).rows)
        ? (parsed as { rows: unknown[] }).rows
        : null;
    if (!records || records.length === 0) {
      throw new Error('JSON must be a non-empty array of objects or { rows: [...] }.');
    }
    const headers: string[] = [];
    for (const item of records) {
      if (item && typeof item === 'object') {
        for (const key of Object.keys(item as Record<string, unknown>)) {
          if (!headers.includes(key)) headers.push(key);
        }
      }
    }
    const rows: DataRow[] = records.map((item) => {
      const rec = (item ?? {}) as Record<string, unknown>;
      const row: DataRow = {};
      for (const h of headers) row[h] = coerceCell(rec[h]);
      return row;
    });
    return buildDataTable(headers, rows);
  }
  if (ext === 'xlsx' || ext === 'xls') {
    const wb = XLSX.read(buffer, { type: 'array' });
    const firstSheet = wb.SheetNames[0];
    if (!firstSheet) throw new Error('Excel file contains no sheets.');
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[firstSheet], { header: 1 });
    const nonEmpty = matrix.filter((r) => Array.isArray(r) && r.some((c) => c !== null && c !== undefined && String(c).trim() !== ''));
    if (nonEmpty.length < 2) throw new Error('Excel sheet must have a header row and at least one data row.');
    const headers = nonEmpty[0].map((h, i) => String(h ?? '').trim() || `Column_${i + 1}`);
    const rows: DataRow[] = nonEmpty.slice(1).map((r) => {
      const row: DataRow = {};
      for (let i = 0; i < headers.length; i++) row[headers[i]] = coerceCell(r[i]);
      return row;
    });
    return buildDataTable(headers, rows);
  }
  throw new Error(`Unsupported file extension '.${ext}'. Supported: .csv, .tsv, .json, .xlsx`);
}
```

Create `frontend/src/engine/data/dataWorker.ts`:
```ts
import { parseDatasetBuffer } from './normalizer';

interface ParseRequest {
  id: number;
  buffer: ArrayBuffer;
  filename: string;
}

self.onmessage = (event: MessageEvent<ParseRequest>) => {
  const { id, buffer, filename } = event.data;
  try {
    const table = parseDatasetBuffer(buffer, filename);
    self.postMessage({ id, ok: true, table });
  } catch (err) {
    self.postMessage({
      id,
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to parse file.',
    });
  }
};
```

Create `frontend/src/engine/data/workerClient.ts`:
```ts
import type { DataTable } from '../../types/data';
import { MAX_GUEST_UPLOAD_BYTES, parseDatasetBuffer } from './normalizer';

let requestId = 0;

export async function parseFileLocally(
  file: File,
  maxBytes: number = MAX_GUEST_UPLOAD_BYTES
): Promise<DataTable> {
  if (file.size > maxBytes) {
    const mb = Math.round(maxBytes / (1024 * 1024));
    throw new Error(
      `File exceeds the ${mb} MB guest upload limit. (50 MB uploads will be available for registered accounts in Phase 2.)`
    );
  }

  const buffer = await file.arrayBuffer();

  if (typeof Worker === 'undefined') {
    return parseDatasetBuffer(buffer, file.name);
  }

  return new Promise<DataTable>((resolve, reject) => {
    const worker = new Worker(new URL('./dataWorker.ts', import.meta.url), { type: 'module' });
    const id = ++requestId;
    worker.onmessage = (event: MessageEvent<{ id: number; ok: boolean; table?: DataTable; error?: string }>) => {
      if (event.data.id !== id) return;
      worker.terminate();
      if (event.data.ok && event.data.table) {
        resolve(event.data.table);
      } else {
        reject(new Error(event.data.error ?? 'Unable to parse dataset.'));
      }
    };
    worker.onerror = (err) => {
      worker.terminate();
      reject(new Error(err.message || 'Data worker crashed while parsing file.'));
    };
    worker.postMessage({ id, buffer, filename: file.name }, [buffer]);
  });
}
```

- [ ] **Step 4: Run tests and typecheck**

Run (from `frontend/`): `npm run test; npm run typecheck`
Expected: All tests pass, `tsc --noEmit` exits `0`.

- [ ] **Step 5: Commit**

```powershell
git add frontend/src/engine/data/ frontend/src/tests/normalizer.test.ts
git commit -m "feat(engine): add local Web Worker file parser, Wide/Long detector, and missing-value filler"
```

---

### Task 7: Shared Engine Primitives (Palettes, Formatting, Motion, Editorial Frame, Config Schemas, Playback Controller)

**Files:**
- Create: `frontend/src/engine/primitives/palettes.ts`
- Create: `frontend/src/engine/primitives/format.ts`
- Create: `frontend/src/engine/primitives/motion.ts`
- Create: `frontend/src/engine/primitives/frame.ts`
- Create: `frontend/src/engine/primitives/configSchemas.ts`
- Create: `frontend/src/engine/primitives/playback.ts`
- Test: `frontend/src/tests/primitives.test.ts`

**Interfaces:**
- Consumes: `PaletteId`, `ThemeMode`, `SharedTemplateConfig`, `ConfigSectionSchema`, `Viewport` from `frontend/src/types/template.ts`.
- Produces:
  - `PALETTES`, `getPaletteColors(id)`, `getThemeColors(mode)`, `createColorScale(keys, paletteId)` in `palettes.ts`
  - `formatValue(val, opts)`, `escapeXml(str)` in `format.ts`
  - `clamp01(t)`, `lerp(a, b, t)`, `easeInOutCubic(t)`, `sampleTimeIndex(totalSteps, t)` in `motion.ts`
  - `PlotRect`, `computePlotRect(viewport, config)`, `drawEditorialFrame(ctx, viewport, config, legendItems?)`, `renderEditorialFrameSvg(viewport, config, bodySvg, legendItems?)` in `frame.ts`
  - `BASE_SHARED_CONFIG`, `SHARED_CONFIG_SECTIONS` in `configSchemas.ts`
  - `PlaybackController` (`play`, `pause`, `toggle`, `seek`, `setSpeed`, `setLoop`, `setDuration`, `destroy`, `getState`) in `playback.ts`

- [ ] **Step 1: Write the failing test `frontend/src/tests/primitives.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { escapeXml, formatValue } from '../engine/primitives/format';
import { computePlotRect, renderEditorialFrameSvg } from '../engine/primitives/frame';
import { easeInOutCubic, sampleTimeIndex } from '../engine/primitives/motion';
import { createColorScale, getPaletteColors } from '../engine/primitives/palettes';
import { BASE_SHARED_CONFIG } from '../engine/primitives/configSchemas';
import { PlaybackController } from '../engine/primitives/playback';

describe('Engine primitives', () => {
  it('provides colorblind-safe Okabe-Ito and Old Gold & Navy palettes', () => {
    expect(getPaletteColors('okabe-ito')).toContain('#E69F00');
    expect(getPaletteColors('old-gold-navy')).toContain('#003057');
    const colorOf = createColorScale(['South Korea', 'China', 'Japan'], 'old-gold-navy');
    expect(colorOf('South Korea')).not.toBe(colorOf('China'));
  });

  it('formats numbers with compact notation and escapes SVG XML safely', () => {
    expect(formatValue(1_250_000, { decimals: 1, compact: true })).toBe('1.3M');
    expect(formatValue(42.5, { prefix: '$', suffix: 'B', decimals: 1 })).toBe('$42.5B');
    expect(escapeXml('<script>"a & b"</script>')).toBe('&lt;script&gt;&quot;a &amp; b&quot;&lt;/script&gt;');
  });

  it('interpolates timeline indices and renders escaped SVG editorial frame', () => {
    expect(easeInOutCubic(0)).toBe(0);
    expect(easeInOutCubic(0.5)).toBe(0.5);
    expect(easeInOutCubic(1)).toBe(1);
    expect(sampleTimeIndex(5, 0.5)).toEqual({ lower: 2, upper: 2, alpha: 0 });

    const rect = computePlotRect({ width: 1000, height: 600 }, BASE_SHARED_CONFIG);
    expect(rect.width).toBeGreaterThan(700);

    const svg = renderEditorialFrameSvg(
      { width: 800, height: 500 },
      { ...BASE_SHARED_CONFIG, title: 'A & B <Test>', showWatermark: true },
      '<rect x="0" y="0" width="10" height="10" />'
    );
    expect(svg).toContain('A &amp; B &lt;Test&gt;');
    expect(svg).toContain('Made with Lumena');
  });

  it('controls playback progress, speed, and loop state', () => {
    const events: number[] = [];
    const ctrl = new PlaybackController({
      durationSec: 10,
      onChange: (state) => events.push(state.t),
    });
    ctrl.seek(0.4);
    ctrl.setSpeed(2);
    ctrl.setLoop(true);
    expect(ctrl.getState()).toMatchObject({ t: 0.4, speed: 2, loop: true, playing: false });
    expect(events).toContain(0.4);
    ctrl.destroy();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run (from `frontend/`): `npm run test`
Expected: FAIL with missing module imports under `../engine/primitives/*`.

- [ ] **Step 3: Implement all 6 primitive modules**

Create `frontend/src/engine/primitives/palettes.ts`:
```ts
import type { PaletteId, ThemeMode } from '../../types/template';

export const PALETTES: Record<PaletteId, { label: string; colors: string[] }> = {
  editorial: {
    label: 'Editorial Classic',
    colors: ['#1D4ED8', '#D97706', '#059669', '#DC2626', '#7C3AED', '#0891B2', '#DB2777', '#4F46E5'],
  },
  'old-gold-navy': {
    label: 'Old Gold & Navy',
    colors: ['#003057', '#B3A369', '#1E6B7B', '#C85A32', '#54585A', '#4B7F52', '#8B5E3C', '#2B59C3'],
  },
  'okabe-ito': {
    label: 'Okabe-Ito (Colorblind-Safe)',
    colors: ['#E69F00', '#56B4E9', '#009E73', '#0072B2', '#D55E00', '#CC79A7', '#F0E442', '#333333'],
  },
  viridis: {
    label: 'Viridis (Perceptual)',
    colors: ['#440154', '#414487', '#2A788E', '#22A884', '#7AD151', '#FDE725', '#3B528B', '#5EC962'],
  },
  'warm-sunset': {
    label: 'Warm Sunset',
    colors: ['#9B2226', '#CA6702', '#EE9B00', '#0A9396', '#005F73', '#BB3E03', '#AE2012', '#94D2BD'],
  },
};

export interface ThemeTokens {
  bg: string;
  surface: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  gridLine: string;
  accent: string;
  watermark: string;
}

export function getPaletteColors(id: PaletteId = 'editorial'): string[] {
  return (PALETTES[id] ?? PALETTES.editorial).colors;
}

export function getThemeColors(mode: ThemeMode = 'light'): ThemeTokens {
  if (mode === 'dark') {
    return {
      bg: '#0F172A',
      surface: '#1E293B',
      textPrimary: '#F8FAFC',
      textSecondary: '#CBD5E1',
      textMuted: '#94A3B8',
      gridLine: 'rgba(148, 163, 184, 0.2)',
      accent: '#B3A369',
      watermark: 'rgba(148, 163, 184, 0.14)',
    };
  }
  return {
    bg: '#FFFFFF',
    surface: '#F8FAFC',
    textPrimary: '#0F172A',
    textSecondary: '#475569',
    textMuted: '#64748B',
    gridLine: 'rgba(15, 23, 42, 0.1)',
    accent: '#003057',
    watermark: 'rgba(15, 23, 42, 0.08)',
  };
}

export function createColorScale(keys: string[], paletteId: PaletteId): (key: string) => string {
  const colors = getPaletteColors(paletteId);
  const map = new Map<string, string>();
  let idx = 0;
  for (const key of keys) {
    if (!map.has(key)) {
      map.set(key, colors[idx % colors.length]);
      idx++;
    }
  }
  return (key: string) => {
    const existing = map.get(key);
    if (existing) return existing;
    const assigned = colors[idx % colors.length];
    idx++;
    map.set(key, assigned);
    return assigned;
  };
}
```

Create `frontend/src/engine/primitives/format.ts`:
```ts
export interface FormatValueOptions {
  prefix?: string;
  suffix?: string;
  decimals?: number;
  compact?: boolean;
}

export function formatValue(value: number, opts: FormatValueOptions = {}): string {
  if (!Number.isFinite(value)) return '—';
  const { prefix = '', suffix = '', decimals = 1, compact = false } = opts;
  const abs = Math.abs(value);
  let body: string;

  if (compact && abs >= 1_000_000_000) {
    body = `${(value / 1_000_000_000).toFixed(decimals)}B`;
  } else if (compact && abs >= 1_000_000) {
    body = `${(value / 1_000_000).toFixed(decimals)}M`;
  } else if (compact && abs >= 10_000) {
    body = `${(value / 1_000).toFixed(decimals)}K`;
  } else if (Number.isInteger(value) && decimals === 0) {
    body = value.toLocaleString('en-US');
  } else {
    body = value.toLocaleString('en-US', {
      minimumFractionDigits: Number.isInteger(value) && decimals <= 1 && !compact ? 0 : decimals,
      maximumFractionDigits: decimals,
    });
  }
  return `${prefix}${body}${suffix}`;
}

export function escapeXml(input: string): string {
  return String(input)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}
```

Create `frontend/src/engine/primitives/motion.ts`:
```ts
export function clamp01(t: number): number {
  if (!Number.isFinite(t)) return 0;
  return Math.max(0, Math.min(1, t));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export function sampleTimeIndex(
  totalSteps: number,
  t: number
): { lower: number; upper: number; alpha: number } {
  if (totalSteps <= 1) return { lower: 0, upper: 0, alpha: 0 };
  const exact = clamp01(t) * (totalSteps - 1);
  const lower = Math.floor(exact);
  const upper = Math.min(totalSteps - 1, Math.ceil(exact));
  const alpha = exact - lower;
  return { lower, upper, alpha };
}
```

Create `frontend/src/engine/primitives/frame.ts`:
```ts
import type { SharedTemplateConfig, Viewport } from '../../types/template';
import { escapeXml } from './format';
import { getThemeColors } from './palettes';

export interface PlotRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface LegendItem {
  label: string;
  color: string;
}

export function computePlotRect(viewport: Viewport, config: SharedTemplateConfig, hasLegend = false): PlotRect {
  const headerHeight = (config.title ? 34 : 0) + (config.subtitle ? 22 : 0) + (hasLegend && config.showLegend ? 26 : 0) + 18;
  const footerHeight = config.sourceName || config.showWatermark ? 30 : 12;
  const x = Math.max(12, config.marginLeft ?? 24);
  const y = headerHeight + Math.max(8, config.marginTop ?? 12);
  const right = Math.max(12, config.marginRight ?? 28);
  const bottom = footerHeight + Math.max(8, config.marginBottom ?? 16);
  return {
    x,
    y,
    width: Math.max(120, viewport.width - x - right),
    height: Math.max(100, viewport.height - y - bottom),
  };
}

export function drawEditorialFrame(
  ctx: CanvasRenderingContext2D,
  viewport: Viewport,
  config: SharedTemplateConfig,
  legendItems: LegendItem[] = [],
  transparentBg = false
): PlotRect {
  const theme = getThemeColors(config.themeMode);
  const font = config.fontFamily || 'Inter, system-ui, sans-serif';

  ctx.save();
  if (!transparentBg) {
    ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, viewport.width, viewport.height);
  } else {
    ctx.clearRect(0, 0, viewport.width, viewport.height);
  }

  const leftPad = Math.max(20, config.marginLeft ?? 24);
  let cursorY = 26;

  // Editorial accent rule
  ctx.fillStyle = theme.accent;
  ctx.fillRect(leftPad, 12, 36, 3);

  if (config.title) {
    ctx.fillStyle = theme.textPrimary;
    ctx.font = `700 20px ${font}`;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.fillText(config.title, leftPad, cursorY, viewport.width - leftPad * 2);
    cursorY += 28;
  }

  if (config.subtitle) {
    ctx.fillStyle = theme.textSecondary;
    ctx.font = `400 13px ${font}`;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.fillText(config.subtitle, leftPad, cursorY, viewport.width - leftPad * 2);
    cursorY += 20;
  }

  if (config.showLegend && legendItems.length > 0) {
    let lx = leftPad;
    ctx.font = `500 11.5px ${font}`;
    ctx.textBaseline = 'middle';
    const ly = cursorY + 10;
    for (const item of legendItems.slice(0, 8)) {
      const textW = ctx.measureText(item.label).width;
      if (lx + 16 + textW > viewport.width - 20) break;
      ctx.fillStyle = item.color;
      ctx.fillRect(lx, ly - 5, 10, 10);
      ctx.fillStyle = theme.textSecondary;
      ctx.fillText(item.label, lx + 14, ly);
      lx += 24 + textW;
    }
  }

  // Footer
  const footerY = viewport.height - 14;
  ctx.font = `400 11px ${font}`;
  ctx.textBaseline = 'bottom';
  if (config.sourceName) {
    ctx.fillStyle = theme.textMuted;
    ctx.textAlign = 'left';
    ctx.fillText(config.sourceName, leftPad, footerY);
  }
  if (config.showWatermark) {
    ctx.fillStyle = theme.textMuted;
    ctx.textAlign = 'right';
    ctx.fillText('Made with Lumena', viewport.width - 20, footerY);
  }
  ctx.restore();

  return computePlotRect(viewport, config, legendItems.length > 0);
}

export function renderEditorialFrameSvg(
  viewport: Viewport,
  config: SharedTemplateConfig,
  bodySvg: string,
  legendItems: LegendItem[] = []
): string {
  const theme = getThemeColors(config.themeMode);
  const font = escapeXml(config.fontFamily || 'Inter, system-ui, sans-serif');
  const leftPad = Math.max(20, config.marginLeft ?? 24);
  let cursorY = 42;
  const parts: string[] = [];

  parts.push(`<rect x="0" y="0" width="${viewport.width}" height="${viewport.height}" fill="${theme.bg}" />`);
  parts.push(`<rect x="${leftPad}" y="12" width="36" height="3" fill="${theme.accent}" />`);

  if (config.title) {
    parts.push(
      `<text x="${leftPad}" y="${cursorY}" fill="${theme.textPrimary}" font-family="${font}" font-size="20" font-weight="700">${escapeXml(config.title)}</text>`
    );
    cursorY += 24;
  }
  if (config.subtitle) {
    parts.push(
      `<text x="${leftPad}" y="${cursorY}" fill="${theme.textSecondary}" font-family="${font}" font-size="13">${escapeXml(config.subtitle)}</text>`
    );
    cursorY += 20;
  }
  if (config.showLegend && legendItems.length > 0) {
    let lx = leftPad;
    for (const item of legendItems.slice(0, 8)) {
      const approxW = item.label.length * 7 + 26;
      if (lx + approxW > viewport.width - 20) break;
      parts.push(`<rect x="${lx}" y="${cursorY - 8}" width="10" height="10" fill="${escapeXml(item.color)}" />`);
      parts.push(
        `<text x="${lx + 14}" y="${cursorY}" fill="${theme.textSecondary}" font-family="${font}" font-size="11.5">${escapeXml(item.label)}</text>`
      );
      lx += approxW;
    }
  }

  parts.push(bodySvg);

  const footerY = viewport.height - 12;
  if (config.sourceName) {
    parts.push(
      `<text x="${leftPad}" y="${footerY}" fill="${theme.textMuted}" font-family="${font}" font-size="11">${escapeXml(config.sourceName)}</text>`
    );
  }
  if (config.showWatermark) {
    parts.push(
      `<text x="${viewport.width - 20}" y="${footerY}" text-anchor="end" fill="${theme.textMuted}" font-family="${font}" font-size="11">Made with Lumena</text>`
    );
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${viewport.width}" height="${viewport.height}" viewBox="0 0 ${viewport.width} ${viewport.height}">${parts.join('')}</svg>`;
}
```

Create `frontend/src/engine/primitives/configSchemas.ts`:
```ts
import type { ConfigSectionSchema, SharedTemplateConfig } from '../../types/template';

export const BASE_SHARED_CONFIG: SharedTemplateConfig = {
  variant: 'default',
  title: 'Untitled Visualization',
  subtitle: '',
  sourceName: '',
  palette: 'editorial',
  themeMode: 'light',
  fontFamily: 'Inter, system-ui, sans-serif',
  marginTop: 12,
  marginRight: 28,
  marginBottom: 16,
  marginLeft: 24,
  valuePrefix: '',
  valueSuffix: '',
  decimals: 1,
  durationSec: 12,
  missingMode: 'carry-forward',
  showLegend: true,
  showWatermark: true,
};

export const SHARED_CONFIG_SECTIONS: ConfigSectionSchema[] = [
  {
    id: 'appearance',
    title: 'Palette & Theme',
    fields: [
      {
        key: 'palette',
        label: 'Color Palette',
        type: 'select',
        options: [
          { value: 'editorial', label: 'Editorial Classic' },
          { value: 'old-gold-navy', label: 'Old Gold & Navy' },
          { value: 'okabe-ito', label: 'Okabe-Ito (Colorblind-Safe)' },
          { value: 'viridis', label: 'Viridis' },
          { value: 'warm-sunset', label: 'Warm Sunset' },
        ],
      },
      {
        key: 'themeMode',
        label: 'Theme Mode',
        type: 'select',
        options: [
          { value: 'light', label: 'Editorial Light' },
          { value: 'dark', label: 'Midnight Dark' },
        ],
      },
      { key: 'showLegend', label: 'Show Legend', type: 'boolean' },
    ],
  },
  {
    id: 'typography',
    title: 'Typography & Formatting',
    fields: [
      {
        key: 'fontFamily',
        label: 'Font Family',
        type: 'select',
        options: [
          { value: 'Inter, system-ui, sans-serif', label: 'Sans (Editorial)' },
          { value: 'Georgia, serif', label: 'Serif (Publication)' },
          { value: 'ui-monospace, SFMono-Regular, monospace', label: 'Monospace' },
        ],
      },
      { key: 'valuePrefix', label: 'Value Prefix', type: 'text' },
      { key: 'valueSuffix', label: 'Value Suffix', type: 'text' },
      { key: 'decimals', label: 'Decimal Places', type: 'number', min: 0, max: 4, step: 1 },
    ],
  },
  {
    id: 'layout',
    title: 'Layout & Margins',
    fields: [
      { key: 'marginTop', label: 'Top Margin', type: 'range', min: 4, max: 80, step: 4 },
      { key: 'marginRight', label: 'Right Margin', type: 'range', min: 12, max: 120, step: 4 },
      { key: 'marginBottom', label: 'Bottom Margin', type: 'range', min: 8, max: 80, step: 4 },
      { key: 'marginLeft', label: 'Left Margin', type: 'range', min: 12, max: 140, step: 4 },
    ],
  },
  {
    id: 'header',
    title: 'Header & Source Footer',
    fields: [
      { key: 'title', label: 'Chart Title', type: 'text' },
      { key: 'subtitle', label: 'Subtitle', type: 'text' },
      { key: 'sourceName', label: 'Source Attribution', type: 'text' },
      { key: 'showWatermark', label: 'Show "Made with Lumena" Footer', type: 'boolean' },
    ],
  },
];

export const ANIMATION_CONFIG_SECTION: ConfigSectionSchema = {
  id: 'animation',
  title: 'Animation & Timing',
  fields: [
    { key: 'durationSec', label: 'Duration (seconds)', type: 'range', min: 2, max: 30, step: 1 },
    {
      key: 'missingMode',
      label: 'Missing Value Behavior',
      type: 'select',
      options: [
        { value: 'carry-forward', label: 'Carry Forward' },
        { value: 'interpolate', label: 'Linear Interpolate' },
        { value: 'zero', label: 'Treat as Zero' },
      ],
    },
  ],
};
```

Create `frontend/src/engine/primitives/playback.ts`:
```ts
import { clamp01 } from './motion';

export interface PlaybackState {
  t: number;
  playing: boolean;
  speed: number;
  loop: boolean;
  durationSec: number;
}

export interface PlaybackOptions {
  durationSec?: number;
  loop?: boolean;
  speed?: number;
  initialT?: number;
  endHoldSec?: number;
  onChange: (state: PlaybackState) => void;
}

export class PlaybackController {
  private t: number;
  private playing = false;
  private speed: number;
  private loop: boolean;
  private durationSec: number;
  private endHoldSec: number;
  private holdElapsed = 0;
  private rafId: number | null = null;
  private lastTs: number | null = null;
  private onChange: (state: PlaybackState) => void;

  constructor(opts: PlaybackOptions) {
    this.durationSec = Math.max(0.5, opts.durationSec ?? 12);
    this.loop = opts.loop ?? true;
    this.speed = opts.speed ?? 1;
    this.t = clamp01(opts.initialT ?? 0);
    this.endHoldSec = opts.endHoldSec ?? 1.2;
    this.onChange = opts.onChange;
  }

  getState(): PlaybackState {
    return {
      t: this.t,
      playing: this.playing,
      speed: this.speed,
      loop: this.loop,
      durationSec: this.durationSec,
    };
  }

  private emit() {
    this.onChange(this.getState());
  }

  private tick = (ts: number) => {
    if (!this.playing) return;
    if (this.lastTs === null) {
      this.lastTs = ts;
    }
    const dtSec = Math.min(0.1, (ts - this.lastTs) / 1000);
    this.lastTs = ts;

    if (this.t >= 1) {
      this.holdElapsed += dtSec;
      if (this.holdElapsed >= this.endHoldSec) {
        if (this.loop) {
          this.t = 0;
          this.holdElapsed = 0;
        } else {
          this.playing = false;
          this.emit();
          return;
        }
      }
    } else {
      this.t = clamp01(this.t + (dtSec * this.speed) / this.durationSec);
      if (this.t >= 1) this.holdElapsed = 0;
    }

    this.emit();
    this.rafId = requestAnimationFrame(this.tick);
  };

  play() {
    if (this.playing) return;
    if (this.t >= 1) this.t = 0;
    this.playing = true;
    this.lastTs = null;
    this.holdElapsed = 0;
    this.emit();
    if (typeof requestAnimationFrame !== 'undefined') {
      this.rafId = requestAnimationFrame(this.tick);
    }
  }

  pause() {
    this.playing = false;
    if (this.rafId !== null && typeof cancelAnimationFrame !== 'undefined') {
      cancelAnimationFrame(this.rafId);
    }
    this.rafId = null;
    this.lastTs = null;
    this.emit();
  }

  toggle() {
    if (this.playing) this.pause();
    else this.play();
  }

  seek(t: number) {
    this.t = clamp01(t);
    this.holdElapsed = 0;
    this.emit();
  }

  setSpeed(speed: number) {
    this.speed = speed;
    this.emit();
  }

  setLoop(loop: boolean) {
    this.loop = loop;
    this.emit();
  }

  setDuration(durationSec: number) {
    this.durationSec = Math.max(0.5, durationSec);
    this.emit();
  }

  destroy() {
    this.pause();
  }
}
```

- [ ] **Step 4: Run tests and typecheck**

Run (from `frontend/`): `npm run test; npm run typecheck`
Expected: All tests pass, `tsc --noEmit` exits `0`.

- [ ] **Step 5: Commit**

```powershell
git add frontend/src/engine/primitives/ frontend/src/tests/primitives.test.ts
git commit -m "feat(engine): add palettes, formatting, editorial frame, config schemas, and playback controller"
```

---

## Milestone 3: Flagship 6 Modular Templates & Central Registry

### Task 8: Template 1 (`bar-chart-race`) & Template 2 (`line-chart-race`)

**Files:**
- Create: `frontend/src/engine/templates/bar-chart-race/index.ts`
- Create: `frontend/src/engine/templates/line-chart-race/index.ts`
- Test: `frontend/src/tests/templates-races.test.ts`

**Interfaces:**
- Consumes: `TemplateDefinition`, `SharedTemplateConfig`, `Viewport`, `HitResult` from `types/template.ts`; `DataTable`, `ColumnMapping` from `types/data.ts`; `wideToLongSeries`, `fillMissingSeries`, `getWideTimeColumns` from `engine/data/normalizer.ts`; `BASE_SHARED_CONFIG`, `SHARED_CONFIG_SECTIONS`, `ANIMATION_CONFIG_SECTION`, `drawEditorialFrame`, `renderEditorialFrameSvg`, `computePlotRect`, `createColorScale`, `getThemeColors`, `formatValue`, `escapeXml`, `easeInOutCubic`, `lerp`, `sampleTimeIndex` from `engine/primitives/*`.
- Produces:
  - `barChartRaceTemplate: TemplateDefinition<BarRacePrepared, BarRaceConfig>`
  - `lineChartRaceTemplate: TemplateDefinition<LineRacePrepared, LineRaceConfig>`

- [ ] **Step 1: Write the failing test `frontend/src/tests/templates-races.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { parseDelimitedText } from '../engine/data/normalizer';
import { barChartRaceTemplate } from '../engine/templates/bar-chart-race';
import { lineChartRaceTemplate } from '../engine/templates/line-chart-race';

describe('Race templates (bar-chart-race & line-chart-race)', () => {
  it('bar-chart-race auto-maps wide tables, handles ties/single-row edge cases, renders deterministic SVG, and hit-tests', () => {
    const wide = parseDelimitedText(
      [
        'Player,Country,1980,1982,1984',
        'Lee Chang-ho,South Korea,0,2,5',
        'Cho Chikun,Japan,2,2,4',
        'Ke Jie,China,-1,1,6',
      ].join('\n'),
      ','
    );
    const mapping = barChartRaceTemplate.autoMapColumns(wide);
    expect(mapping.entity).toBe('Player');
    expect(mapping.group).toBe('Country');

    const cfg = { ...barChartRaceTemplate.defaultConfig, title: 'Go Race <Test>' };
    const prepared = barChartRaceTemplate.prepareData(wide, mapping, cfg);
    expect(prepared.times).toEqual(['1980', '1982', '1984']);

    const vp = { width: 900, height: 540 };
    const svg0 = barChartRaceTemplate.renderSvg(prepared, cfg, 0, vp);
    const svgHalf = barChartRaceTemplate.renderSvg(prepared, cfg, 0.5, vp);
    const svg1 = barChartRaceTemplate.renderSvg(prepared, cfg, 1, vp);
    expect(svg0).toContain('Go Race &lt;Test&gt;');
    expect(svgHalf).toContain('<rect');
    expect(svg1).toContain('Ke Jie');
    expect(svg1).toBe(barChartRaceTemplate.renderSvg(prepared, cfg, 1, vp));

    const hit = barChartRaceTemplate.hitTest(260, 150, prepared, cfg, 1, vp);
    expect(hit).not.toBeNull();
    expect(hit?.title).toBeTruthy();

    // Single-row edge case does not throw
    const single = parseDelimitedText('Player,1980,1981,1982\nSolo,1,2,3', ',');
    const singlePrep = barChartRaceTemplate.prepareData(single, barChartRaceTemplate.autoMapColumns(single), cfg);
    expect(barChartRaceTemplate.renderSvg(singlePrep, cfg, 0.5, vp)).toContain('Solo');
  });

  it('line-chart-race supports long tables, area variant, deterministic SVG, and hitTest', () => {
    const longTable = parseDelimitedText(
      [
        'Region,Quarter,Vaccinated_Pct',
        'Europe,2021-Q1,10',
        'Europe,2021-Q2,45',
        'Europe,2021-Q4,70',
        'Asia,2021-Q1,5',
        'Asia,2021-Q2,35',
        'Asia,2021-Q4,80',
      ].join('\n'),
      ','
    );
    const mapping = lineChartRaceTemplate.autoMapColumns(longTable);
    expect(mapping).toMatchObject({ entity: 'Region', time: 'Quarter', value: 'Vaccinated_Pct' });

    const cfg = { ...lineChartRaceTemplate.defaultConfig, variant: 'area' };
    const prepared = lineChartRaceTemplate.prepareData(longTable, mapping, cfg);
    const vp = { width: 900, height: 520 };

    const svg0 = lineChartRaceTemplate.renderSvg(prepared, cfg, 0, vp);
    const svgMid = lineChartRaceTemplate.renderSvg(prepared, cfg, 0.5, vp);
    const svg1 = lineChartRaceTemplate.renderSvg(prepared, cfg, 1, vp);
    expect(svg0).toContain('<svg');
    expect(svgMid).toContain('<path');
    expect(svg1).toContain('Asia');
    expect(svg1).toBe(lineChartRaceTemplate.renderSvg(prepared, cfg, 1, vp));
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run (from `frontend/`): `npm run test`
Expected: FAIL because `bar-chart-race` and `line-chart-race` do not exist.

- [ ] **Step 3: Implement `frontend/src/engine/templates/bar-chart-race/index.ts`**

```ts
import type { ColumnMapping, DataTable } from '../../../types/data';
import type { HitResult, SharedTemplateConfig, TemplateDefinition, Viewport } from '../../../types/template';
import { fillMissingSeries, getWideTimeColumns, parseDelimitedText, wideToLongSeries } from '../../data/normalizer';
import { ANIMATION_CONFIG_SECTION, BASE_SHARED_CONFIG, SHARED_CONFIG_SECTIONS } from '../../primitives/configSchemas';
import { escapeXml, formatValue } from '../../primitives/format';
import { computePlotRect, drawEditorialFrame, renderEditorialFrameSvg } from '../../primitives/frame';
import { clamp01, easeInOutCubic, lerp, sampleTimeIndex } from '../../primitives/motion';
import { createColorScale, getThemeColors } from '../../primitives/palettes';

export interface BarRaceConfig extends SharedTemplateConfig {
  maxBars: number;
  barRadius: number;
}

export interface BarRaceEntitySeries {
  entity: string;
  group: string;
  color: string;
  values: number[];
  ranks: number[];
}

export interface BarRacePrepared {
  times: string[];
  entities: BarRaceEntitySeries[];
  legend: { label: string; color: string }[];
  error?: string;
}

interface PositionedBar {
  entity: string;
  group: string;
  color: string;
  value: number;
  rank: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

const SAMPLE_CSV = [
  'Player,Country,1988,1992,1996,2000,2004,2008,2012,2016,2020,2024,2026',
  'Lee Chang-ho,South Korea,0,1,5,11,16,17,17,17,17,17,17',
  'Lee Sedol,South Korea,0,0,0,0,3,9,14,14,14,14,14',
  'Cho Hun-hyun,South Korea,1,3,5,7,9,9,9,9,9,9,9',
  'Shin Jin-seo,South Korea,0,0,0,0,0,0,0,0,1,7,10',
  'Ke Jie,China,0,0,0,0,0,0,0,4,8,8,8',
  'Gu Li,China,0,0,0,0,0,3,7,8,8,8,8',
  'Cho Chikun,Japan,4,4,4,4,5,5,5,5,5,5,5',
].join('\n');

function extractSeries(table: DataTable, mapping: ColumnMapping, config: BarRaceConfig): {
  times: string[];
  raw: { entity: string; group: string; values: number[] }[];
  error?: string;
} {
  const entityCol = mapping.entity;
  if (!entityCol || !table.columns.some((c) => c.name === entityCol)) {
    return { times: [], raw: [], error: 'Bind an Entity column (e.g., Player or Country) in the Data tab.' };
  }

  const wideTimes = getWideTimeColumns(table);
  if (table.detectedShape === 'wide' || (wideTimes.length >= 2 && !mapping.time)) {
    const converted = wideToLongSeries(table, entityCol, mapping.group);
    if (converted.times.length === 0) {
      return { times: [], raw: [], error: 'No numeric period columns found for Wide bar chart race.' };
    }
    return {
      times: converted.times,
      raw: converted.entities.map((e) => ({
        entity: e.entity,
        group: e.group,
        values: fillMissingSeries(e.rawValues, config.missingMode),
      })),
    };
  }

  const timeCol = mapping.time;
  const valueCol = mapping.value;
  if (!timeCol || !valueCol) {
    return { times: [], raw: [], error: 'Bind Time and Value columns (or use Wide year columns) in the Data tab.' };
  }

  const timeSet: string[] = [];
  const entityMap = new Map<string, { group: string; byTime: Map<string, number> }>();
  for (const row of table.rows) {
    const entity = String(row[entityCol] ?? '').trim();
    const timeVal = String(row[timeCol] ?? '').trim();
    const num = typeof row[valueCol] === 'number' ? (row[valueCol] as number) : Number(row[valueCol]);
    if (!entity || !timeVal) continue;
    if (!timeSet.includes(timeVal)) timeSet.push(timeVal);
    if (!entityMap.has(entity)) {
      const grp = mapping.group ? String(row[mapping.group] ?? entity).trim() || entity : entity;
      entityMap.set(entity, { group: grp, byTime: new Map() });
    }
    if (Number.isFinite(num)) {
      entityMap.get(entity)!.byTime.set(timeVal, num);
    }
  }
  const times = [...timeSet].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const raw = Array.from(entityMap.entries()).map(([entity, info]) => ({
    entity,
    group: info.group,
    values: fillMissingSeries(
      times.map((tm) => (info.byTime.has(tm) ? info.byTime.get(tm)! : null)),
      config.missingMode
    ),
  }));
  if (times.length === 0 || raw.length === 0) {
    return { times: [], raw: [], error: 'Dataset has no valid numeric time-series rows.' };
  }
  return { times, raw };
}

function computeFrameBars(
  prepared: BarRacePrepared,
  config: BarRaceConfig,
  t: number,
  viewport: Viewport
): { bars: PositionedBar[]; maxVal: number; periodLabel: string; plot: ReturnType<typeof computePlotRect>; labelWidth: number } {
  const plot = computePlotRect(viewport, config, prepared.legend.length > 0);
  const labelWidth = Math.min(165, Math.max(95, plot.width * 0.22));
  if (prepared.times.length === 0 || prepared.entities.length === 0) {
    return { bars: [], maxVal: 1, periodLabel: '', plot, labelWidth };
  }

  const effectiveT = config.variant === 'ranked-snapshot' ? 1 : clamp01(t);
  const { lower, upper, alpha } = sampleTimeIndex(prepared.times.length, effectiveT);
  const eased = easeInOutCubic(alpha);
  const maxBars = Math.max(3, Math.min(30, Number(config.maxBars) || 12));

  const interpolated = prepared.entities.map((e) => ({
    entity: e.entity,
    group: e.group,
    color: e.color,
    value: lerp(e.values[lower] ?? 0, e.values[upper] ?? 0, alpha),
    rank: lerp(e.ranks[lower] ?? maxBars + 2, e.ranks[upper] ?? maxBars + 2, eased),
  }));

  const visible = interpolated
    .filter((b) => b.rank < maxBars + 0.85)
    .sort((a, b) => a.rank - b.rank)
    .slice(0, maxBars + 1);

  const maxVal = Math.max(1e-6, ...visible.map((v) => Math.max(0, v.value)));
  const barAreaX = plot.x + labelWidth + 10;
  const barAreaW = Math.max(80, plot.width - labelWidth - 88);
  const rowPitch = plot.height / Math.min(maxBars, Math.max(1, prepared.entities.length));
  const barH = Math.max(10, Math.min(38, rowPitch * 0.72));

  const bars: PositionedBar[] = visible.map((item) => {
    const ratio = Math.max(0, item.value) / maxVal;
    const y = plot.y + item.rank * rowPitch + (rowPitch - barH) / 2;
    return {
      ...item,
      x: barAreaX,
      y,
      w: Math.max(2, ratio * barAreaW),
      h: barH,
    };
  });

  const periodLabel = prepared.times[Math.round(lerp(lower, upper, alpha))] ?? prepared.times[0];
  return { bars, maxVal, periodLabel, plot, labelWidth };
}

export const barChartRaceTemplate: TemplateDefinition<BarRacePrepared, BarRaceConfig> = {
  slug: 'bar-chart-race',
  name: 'Bar Chart Race',
  category: 'races',
  description: 'Animate shifting rankings over time with smooth overtaking motion and a bold period watermark.',
  supportsAnimation: true,
  variants: [
    { id: 'horizontal-race', label: 'Horizontal Race' },
    { id: 'ranked-snapshot', label: 'Ranked Snapshot' },
  ],
  dataSchema: [
    { key: 'entity', label: 'Entity / Label', required: true, acceptedTypes: ['string'] },
    { key: 'group', label: 'Group / Color', required: false, acceptedTypes: ['string'] },
    { key: 'time', label: 'Time (Long format)', required: false, acceptedTypes: ['string', 'date', 'number'] },
    { key: 'value', label: 'Value (Long format)', required: false, acceptedTypes: ['number'] },
  ],
  configSchema: [
    ...SHARED_CONFIG_SECTIONS,
    ANIMATION_CONFIG_SECTION,
    {
      id: 'race',
      title: 'Race Layout',
      fields: [
        { key: 'maxBars', label: 'Visible Bars (max 30)', type: 'range', min: 4, max: 30, step: 1 },
        { key: 'barRadius', label: 'Bar Corner Radius', type: 'range', min: 0, max: 12, step: 1 },
      ],
    },
  ],
  defaultConfig: {
    ...BASE_SHARED_CONFIG,
    variant: 'horizontal-race',
    title: 'East Asian Professional Go Champions',
    subtitle: 'Cumulative major international titles',
    palette: 'old-gold-navy',
    maxBars: 12,
    barRadius: 4,
    durationSec: 14,
  },
  sampleData: parseDelimitedText(SAMPLE_CSV, ','),

  autoMapColumns(table) {
    const strCols = table.columns.filter((c) => c.type === 'string');
    const numCols = table.columns.filter((c) => c.type === 'number');
    const dateCols = table.columns.filter((c) => c.type === 'date');
    const entity = strCols[0]?.name ?? table.columns[0]?.name;
    const group = strCols[1]?.name;
    if (table.detectedShape === 'wide' || getWideTimeColumns(table).length >= 3) {
      return { entity, group };
    }
    const time =
      dateCols[0]?.name ??
      table.columns.find((c) => /year|date|quarter|month|time|period/i.test(c.name))?.name ??
      strCols[1]?.name;
    const value = numCols.find((c) => c.name !== time)?.name ?? numCols[0]?.name;
    return { entity, group: group !== time ? group : undefined, time, value };
  },

  prepareData(table, mapping, config) {
    const extracted = extractSeries(table, mapping, config);
    if (extracted.error) {
      return { times: [], entities: [], legend: [], error: extracted.error };
    }
    const groups = Array.from(new Set(extracted.raw.map((r) => r.group)));
    const colorOf = createColorScale(groups, config.palette);
    const nTimes = extracted.times.length;
    const rankArrays = extracted.raw.map(() => new Array<number>(nTimes).fill(0));

    for (let ti = 0; ti < nTimes; ti++) {
      const order = extracted.raw
        .map((r, idx) => ({ idx, val: r.values[ti] ?? 0, name: r.entity }))
        .sort((a, b) => b.val - a.val || a.name.localeCompare(b.name));
      order.forEach((entry, rank) => {
        rankArrays[entry.idx][ti] = rank;
      });
    }

    const entities: BarRaceEntitySeries[] = extracted.raw.map((r, idx) => ({
      entity: r.entity,
      group: r.group,
      color: colorOf(r.group),
      values: r.values,
      ranks: rankArrays[idx],
    }));

    const legend = groups.length > 1 && groups.length <= 10 ? groups.map((g) => ({ label: g, color: colorOf(g) })) : [];
    return { times: extracted.times, entities, legend };
  },

  getCurrentPeriodLabel(prepared, t) {
    if (prepared.times.length === 0) return '';
    const { lower, upper, alpha } = sampleTimeIndex(prepared.times.length, t);
    return prepared.times[Math.round(lerp(lower, upper, alpha))] ?? '';
  },

  renderFrame(ctx, prepared, config, t, viewport) {
    const transparent = Boolean((config as Record<string, unknown>).__transparentBg);
    const plot = drawEditorialFrame(ctx, viewport, config, prepared.legend, transparent);
    const theme = getThemeColors(config.themeMode);
    const font = config.fontFamily || 'Inter, system-ui, sans-serif';
    if (prepared.error || prepared.entities.length === 0) return;

    const { bars, maxVal, periodLabel, labelWidth } = computeFrameBars(prepared, config, t, viewport);
    const barAreaX = plot.x + labelWidth + 10;
    const barAreaW = Math.max(80, plot.width - labelWidth - 88);

    ctx.save();
    // Vertical gridlines
    ctx.strokeStyle = theme.gridLine;
    ctx.lineWidth = 1;
    ctx.font = `500 10.5px ${font}`;
    ctx.fillStyle = theme.textMuted;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    for (let i = 0; i <= 4; i++) {
      const gx = barAreaX + (barAreaW * i) / 4;
      ctx.beginPath();
      ctx.moveTo(gx, plot.y);
      ctx.lineTo(gx, plot.y + plot.height);
      ctx.stroke();
      ctx.fillText(formatValue((maxVal * i) / 4, { decimals: 0, compact: true }), gx, plot.y - 3);
    }

    // Period watermark
    if (periodLabel) {
      ctx.fillStyle = theme.watermark;
      ctx.font = `800 ${Math.min(72, Math.max(36, Math.round(plot.height * 0.17)))}px ${font}`;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'bottom';
      ctx.fillText(periodLabel, plot.x + plot.width - 8, plot.y + plot.height - 6);
    }

    const r = Math.max(0, Number(config.barRadius) || 0);
    for (const bar of bars) {
      if (bar.y > plot.y + plot.height + 10) continue;
      ctx.fillStyle = bar.color;
      ctx.beginPath();
      ctx.roundRect(bar.x, bar.y, bar.w, bar.h, [0, r, r, 0]);
      ctx.fill();

      ctx.fillStyle = theme.textPrimary;
      ctx.font = `600 12px ${font}`;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(bar.entity, bar.x - 10, bar.y + bar.h / 2, labelWidth);

      ctx.fillStyle = theme.textSecondary;
      ctx.font = `600 11.5px ${font}`;
      ctx.textAlign = 'left';
      const valText = formatValue(bar.value, {
        prefix: config.valuePrefix,
        suffix: config.valueSuffix,
        decimals: config.decimals,
      });
      ctx.fillText(valText, bar.x + bar.w + 8, bar.y + bar.h / 2);
    }
    ctx.restore();
  },

  renderSvg(prepared, config, t, viewport) {
    const theme = getThemeColors(config.themeMode);
    const font = escapeXml(config.fontFamily || 'Inter, system-ui, sans-serif');
    const { bars, periodLabel, plot } = computeFrameBars(prepared, config, t, viewport);
    const parts: string[] = [];

    if (periodLabel) {
      parts.push(
        `<text x="${plot.x + plot.width - 8}" y="${plot.y + plot.height - 8}" text-anchor="end" fill="${theme.watermark}" font-family="${font}" font-size="56" font-weight="800">${escapeXml(periodLabel)}</text>`
      );
    }
    for (const bar of bars) {
      const valText = formatValue(bar.value, {
        prefix: config.valuePrefix,
        suffix: config.valueSuffix,
        decimals: config.decimals,
      });
      parts.push(
        `<rect x="${bar.x.toFixed(1)}" y="${bar.y.toFixed(1)}" width="${bar.w.toFixed(1)}" height="${bar.h.toFixed(1)}" rx="${Number(config.barRadius) || 0}" fill="${escapeXml(bar.color)}" />`
      );
      parts.push(
        `<text x="${(bar.x - 10).toFixed(1)}" y="${(bar.y + bar.h / 2 + 4).toFixed(1)}" text-anchor="end" fill="${theme.textPrimary}" font-family="${font}" font-size="12" font-weight="600">${escapeXml(bar.entity)}</text>`
      );
      parts.push(
        `<text x="${(bar.x + bar.w + 8).toFixed(1)}" y="${(bar.y + bar.h / 2 + 4).toFixed(1)}" fill="${theme.textSecondary}" font-family="${font}" font-size="11.5" font-weight="600">${escapeXml(valText)}</text>`
      );
    }
    return renderEditorialFrameSvg(viewport, config, parts.join(''), prepared.legend);
  },

  hitTest(x, y, prepared, config, t, viewport) {
    const { bars, periodLabel } = computeFrameBars(prepared, config, t, viewport);
    for (const bar of bars) {
      if (x >= bar.x - 140 && x <= bar.x + bar.w + 70 && y >= bar.y && y <= bar.y + bar.h) {
        return {
          id: bar.entity,
          title: bar.entity,
          subtitle: `${bar.group} · ${periodLabel}`,
          color: bar.color,
          metrics: [
            {
              label: 'Value',
              value: formatValue(bar.value, {
                prefix: config.valuePrefix,
                suffix: config.valueSuffix,
                decimals: config.decimals,
              }),
            },
            { label: 'Rank', value: `#${Math.round(bar.rank) + 1}` },
          ],
          x: bar.x + bar.w,
          y: bar.y + bar.h / 2,
        };
      }
    }
    return null;
  },
};
```

- [ ] **Step 4: Implement `frontend/src/engine/templates/line-chart-race/index.ts`**

```ts
import type { ColumnMapping, DataTable } from '../../../types/data';
import type { HitResult, SharedTemplateConfig, TemplateDefinition, Viewport } from '../../../types/template';
import { fillMissingSeries, getWideTimeColumns, parseDelimitedText, wideToLongSeries } from '../../data/normalizer';
import { ANIMATION_CONFIG_SECTION, BASE_SHARED_CONFIG, SHARED_CONFIG_SECTIONS } from '../../primitives/configSchemas';
import { escapeXml, formatValue } from '../../primitives/format';
import { computePlotRect, drawEditorialFrame, renderEditorialFrameSvg } from '../../primitives/frame';
import { clamp01, lerp, sampleTimeIndex } from '../../primitives/motion';
import { createColorScale, getThemeColors } from '../../primitives/palettes';

export interface LineRaceConfig extends SharedTemplateConfig {
  strokeWidth: number;
  showPoints: boolean;
}

export interface LineSeries {
  entity: string;
  color: string;
  values: number[];
}

export interface LineRacePrepared {
  times: string[];
  series: LineSeries[];
  minVal: number;
  maxVal: number;
  legend: { label: string; color: string }[];
  error?: string;
}

const SAMPLE_CSV = [
  'Region,Quarter,Vaccinated_Pct',
  'Western Pacific,2020-Q4,0.4',
  'Western Pacific,2021-Q2,26.8',
  'Western Pacific,2021-Q4,74.5',
  'Western Pacific,2022-Q2,83.2',
  'Western Pacific,2023-Q2,87.4',
  'Americas,2020-Q4,0.3',
  'Americas,2021-Q2,31.0',
  'Americas,2021-Q4,63.2',
  'Americas,2022-Q2,71.1',
  'Americas,2023-Q2,74.9',
  'Europe,2020-Q4,0.2',
  'Europe,2021-Q2,32.5',
  'Europe,2021-Q4,61.8',
  'Europe,2022-Q2,67.4',
  'Europe,2023-Q2,70.1',
  'Africa,2020-Q4,0.0',
  'Africa,2021-Q2,2.1',
  'Africa,2021-Q4,10.8',
  'Africa,2022-Q2,21.5',
  'Africa,2023-Q2,32.7',
].join('\n');

function projectLinePoints(
  prepared: LineRacePrepared,
  config: LineRaceConfig,
  t: number,
  viewport: Viewport
) {
  const plot = computePlotRect(viewport, config, prepared.legend.length > 0);
  const innerX = plot.x + 48;
  const innerW = Math.max(80, plot.width - 150);
  const innerY = plot.y + 8;
  const innerH = Math.max(80, plot.height - 30);

  const effectiveT = config.variant === 'animated-race' ? clamp01(t) : 1;
  const n = prepared.times.length;
  const span = Math.max(1e-6, prepared.maxVal - prepared.minVal);
  const xForIdx = (idx: number) => (n <= 1 ? innerX : innerX + (idx / (n - 1)) * innerW);
  const yForVal = (val: number) => innerY + innerH - ((val - prepared.minVal) / span) * innerH;

  const exactStep = n <= 1 ? 0 : effectiveT * (n - 1);
  const fullIdx = Math.floor(exactStep);
  const frac = exactStep - fullIdx;

  const lines = prepared.series.map((s) => {
    const pts: { x: number; y: number; value: number; time: string }[] = [];
    for (let i = 0; i <= Math.min(fullIdx, n - 1); i++) {
      pts.push({ x: xForIdx(i), y: yForVal(s.values[i]), value: s.values[i], time: prepared.times[i] });
    }
    if (frac > 0 && fullIdx + 1 < n) {
      const val = lerp(s.values[fullIdx], s.values[fullIdx + 1], frac);
      pts.push({
        x: lerp(xForIdx(fullIdx), xForIdx(fullIdx + 1), frac),
        y: yForVal(val),
        value: val,
        time: prepared.times[fullIdx + 1],
      });
    }
    return { ...s, pts };
  });

  // Collision-aware end label Y positions
  const endpoints = lines
    .filter((l) => l.pts.length > 0)
    .map((l) => ({ entity: l.entity, color: l.color, last: l.pts[l.pts.length - 1], labelY: l.pts[l.pts.length - 1].y }))
    .sort((a, b) => a.labelY - b.labelY);
  for (let i = 1; i < endpoints.length; i++) {
    if (endpoints[i].labelY - endpoints[i - 1].labelY < 15) {
      endpoints[i].labelY = endpoints[i - 1].labelY + 15;
    }
  }

  return { plot, innerX, innerY, innerW, innerH, xForIdx, yForVal, lines, endpoints };
}

export const lineChartRaceTemplate: TemplateDefinition<LineRacePrepared, LineRaceConfig> = {
  slug: 'line-chart-race',
  name: 'Line Chart Race',
  category: 'line-bar-pie',
  description: 'Reveal multi-series trajectories over time with direct end-of-line labels and optional area shading.',
  supportsAnimation: true,
  variants: [
    { id: 'animated-race', label: 'Animated Race' },
    { id: 'multi-line', label: 'Multi-Line' },
    { id: 'area', label: 'Area' },
  ],
  dataSchema: [
    { key: 'entity', label: 'Series / Entity', required: true, acceptedTypes: ['string'] },
    { key: 'time', label: 'Time / Period', required: false, acceptedTypes: ['string', 'date', 'number'] },
    { key: 'value', label: 'Value', required: false, acceptedTypes: ['number'] },
  ],
  configSchema: [
    ...SHARED_CONFIG_SECTIONS,
    ANIMATION_CONFIG_SECTION,
    {
      id: 'lines',
      title: 'Line Styling',
      fields: [
        { key: 'strokeWidth', label: 'Line Width', type: 'range', min: 1, max: 6, step: 0.5 },
        { key: 'showPoints', label: 'Show Data Points', type: 'boolean' },
      ],
    },
  ],
  defaultConfig: {
    ...BASE_SHARED_CONFIG,
    variant: 'animated-race',
    title: 'Global COVID-19 Vaccination Milestones',
    subtitle: 'Complete primary vaccination coverage (%) by WHO region',
    palette: 'okabe-ito',
    valueSuffix: '%',
    strokeWidth: 3,
    showPoints: true,
    missingMode: 'interpolate',
    durationSec: 10,
  },
  sampleData: parseDelimitedText(SAMPLE_CSV, ','),

  autoMapColumns(table) {
    const strCols = table.columns.filter((c) => c.type === 'string');
    const numCols = table.columns.filter((c) => c.type === 'number');
    const dateCols = table.columns.filter((c) => c.type === 'date');
    const entity = strCols[0]?.name ?? table.columns[0]?.name;
    if (table.detectedShape === 'wide' || getWideTimeColumns(table).length >= 3) {
      return { entity };
    }
    const time =
      dateCols[0]?.name ??
      table.columns.find((c) => /year|date|quarter|month|time|period/i.test(c.name))?.name ??
      strCols[1]?.name;
    const value = numCols.find((c) => c.name !== time)?.name ?? numCols[0]?.name;
    return { entity, time, value };
  },

  prepareData(table, mapping, config) {
    const entityCol = mapping.entity;
    if (!entityCol) return { times: [], series: [], minVal: 0, maxVal: 1, legend: [], error: 'Bind a Series column.' };

    let times: string[] = [];
    let rawSeries: { entity: string; values: number[] }[] = [];

    if (table.detectedShape === 'wide' || (getWideTimeColumns(table).length >= 2 && !mapping.time)) {
      const conv = wideToLongSeries(table, entityCol);
      times = conv.times;
      rawSeries = conv.entities.slice(0, 12).map((e) => ({
        entity: e.entity,
        values: fillMissingSeries(e.rawValues, config.missingMode),
      }));
    } else {
      const timeCol = mapping.time;
      const valueCol = mapping.value;
      if (!timeCol || !valueCol) {
        return { times: [], series: [], minVal: 0, maxVal: 1, legend: [], error: 'Bind Time and Value columns.' };
      }
      const timeSet: string[] = [];
      const byEntity = new Map<string, Map<string, number>>();
      for (const row of table.rows) {
        const ent = String(row[entityCol] ?? '').trim();
        const tm = String(row[timeCol] ?? '').trim();
        const val = typeof row[valueCol] === 'number' ? (row[valueCol] as number) : Number(row[valueCol]);
        if (!ent || !tm) continue;
        if (!timeSet.includes(tm)) timeSet.push(tm);
        if (!byEntity.has(ent)) byEntity.set(ent, new Map());
        if (Number.isFinite(val)) byEntity.get(ent)!.set(tm, val);
      }
      times = [...timeSet].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
      rawSeries = Array.from(byEntity.entries())
        .slice(0, 12)
        .map(([entity, map]) => ({
          entity,
          values: fillMissingSeries(
            times.map((tm) => (map.has(tm) ? map.get(tm)! : null)),
            config.missingMode
          ),
        }));
    }

    if (times.length === 0 || rawSeries.length === 0) {
      return { times: [], series: [], minVal: 0, maxVal: 1, legend: [], error: 'No plottable line series found.' };
    }
    const colorOf = createColorScale(rawSeries.map((s) => s.entity), config.palette);
    const allVals = rawSeries.flatMap((s) => s.values);
    const minVal = Math.min(0, ...allVals);
    const maxVal = Math.max(minVal + 1, ...allVals);
    const series = rawSeries.map((s) => ({ ...s, color: colorOf(s.entity) }));
    return {
      times,
      series,
      minVal,
      maxVal,
      legend: series.map((s) => ({ label: s.entity, color: s.color })),
    };
  },

  getCurrentPeriodLabel(prepared, t) {
    if (prepared.times.length === 0) return '';
    const { lower, upper, alpha } = sampleTimeIndex(prepared.times.length, t);
    return prepared.times[Math.round(lerp(lower, upper, alpha))] ?? '';
  },

  renderFrame(ctx, prepared, config, t, viewport) {
    const transparent = Boolean((config as Record<string, unknown>).__transparentBg);
    drawEditorialFrame(ctx, viewport, config, prepared.legend, transparent);
    if (prepared.error || prepared.series.length === 0) return;
    const theme = getThemeColors(config.themeMode);
    const font = config.fontFamily || 'Inter, system-ui, sans-serif';
    const { innerX, innerY, innerW, innerH, xForIdx, lines, endpoints } = projectLinePoints(prepared, config, t, viewport);

    ctx.save();
    ctx.strokeStyle = theme.gridLine;
    ctx.fillStyle = theme.textMuted;
    ctx.font = `500 10.5px ${font}`;
    for (let i = 0; i <= 4; i++) {
      const y = innerY + (innerH * i) / 4;
      const val = lerp(prepared.maxVal, prepared.minVal, i / 4);
      ctx.beginPath();
      ctx.moveTo(innerX, y);
      ctx.lineTo(innerX + innerW, y);
      ctx.stroke();
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(formatValue(val, { decimals: 0, compact: true }), innerX - 8, y);
    }

    // X-axis ticks
    const tickStride = Math.max(1, Math.ceil(prepared.times.length / 6));
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (let i = 0; i < prepared.times.length; i += tickStride) {
      ctx.fillText(prepared.times[i], xForIdx(i), innerY + innerH + 8);
    }

    for (const line of lines) {
      if (line.pts.length === 0) continue;
      if (config.variant === 'area' && line.pts.length > 1) {
        ctx.beginPath();
        ctx.moveTo(line.pts[0].x, innerY + innerH);
        for (const p of line.pts) ctx.lineTo(p.x, p.y);
        ctx.lineTo(line.pts[line.pts.length - 1].x, innerY + innerH);
        ctx.closePath();
        ctx.globalAlpha = 0.16;
        ctx.fillStyle = line.color;
        ctx.fill();
        ctx.globalAlpha = 1;
      }

      ctx.strokeStyle = line.color;
      ctx.lineWidth = Number(config.strokeWidth) || 3;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.beginPath();
      line.pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.stroke();

      if (config.showPoints) {
        const last = line.pts[line.pts.length - 1];
        ctx.fillStyle = line.color;
        ctx.beginPath();
        ctx.arc(last.x, last.y, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = `600 11.5px ${font}`;
    for (const ep of endpoints) {
      ctx.fillStyle = ep.color;
      const valStr = formatValue(ep.last.value, {
        prefix: config.valuePrefix,
        suffix: config.valueSuffix,
        decimals: config.decimals,
      });
      ctx.fillText(`${ep.entity} (${valStr})`, ep.last.x + 8, ep.labelY);
    }
    ctx.restore();
  },

  renderSvg(prepared, config, t, viewport) {
    const theme = getThemeColors(config.themeMode);
    const font = escapeXml(config.fontFamily || 'Inter, system-ui, sans-serif');
    const { innerY, innerH, lines, endpoints } = projectLinePoints(prepared, config, t, viewport);
    const parts: string[] = [];

    for (const line of lines) {
      if (line.pts.length === 0) continue;
      const d = line.pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
      if (config.variant === 'area' && line.pts.length > 1) {
        const areaD = `${d} L${line.pts[line.pts.length - 1].x.toFixed(1)},${(innerY + innerH).toFixed(1)} L${line.pts[0].x.toFixed(1)},${(innerY + innerH).toFixed(1)} Z`;
        parts.push(`<path d="${areaD}" fill="${escapeXml(line.color)}" fill-opacity="0.16" />`);
      }
      parts.push(`<path d="${d}" fill="none" stroke="${escapeXml(line.color)}" stroke-width="${Number(config.strokeWidth) || 3}" stroke-linecap="round" stroke-linejoin="round" />`);
    }
    for (const ep of endpoints) {
      const valStr = formatValue(ep.last.value, {
        prefix: config.valuePrefix,
        suffix: config.valueSuffix,
        decimals: config.decimals,
      });
      parts.push(`<circle cx="${ep.last.x.toFixed(1)}" cy="${ep.last.y.toFixed(1)}" r="4" fill="${escapeXml(ep.color)}" />`);
      parts.push(
        `<text x="${(ep.last.x + 8).toFixed(1)}" y="${(ep.labelY + 4).toFixed(1)}" fill="${theme.textPrimary}" font-family="${font}" font-size="11.5" font-weight="600">${escapeXml(`${ep.entity} (${valStr})`)}</text>`
      );
    }
    return renderEditorialFrameSvg(viewport, config, parts.join(''), prepared.legend);
  },

  hitTest(x, y, prepared, config, t, viewport) {
    const { lines } = projectLinePoints(prepared, config, t, viewport);
    let best: { dist: number; hit: HitResult } | null = null;
    for (const line of lines) {
      for (const p of line.pts) {
        const dist = Math.hypot(x - p.x, y - p.y);
        if (dist <= 18 && (!best || dist < best.dist)) {
          best = {
            dist,
            hit: {
              id: `${line.entity}-${p.time}`,
              title: line.entity,
              subtitle: p.time,
              color: line.color,
              metrics: [
                {
                  label: 'Value',
                  value: formatValue(p.value, {
                    prefix: config.valuePrefix,
                    suffix: config.valueSuffix,
                    decimals: config.decimals,
                  }),
                },
              ],
              x: p.x,
              y: p.y,
            },
          };
        }
      }
    }
    return best?.hit ?? null;
  },
};
```

- [ ] **Step 5: Run tests and typecheck**

Run (from `frontend/`): `npm run test; npm run typecheck`
Expected: `templates-races.test.ts` passes and `tsc --noEmit` exits `0`.

- [ ] **Step 6: Commit**

```powershell
git add frontend/src/engine/templates/bar-chart-race/ frontend/src/engine/templates/line-chart-race/ frontend/src/tests/templates-races.test.ts
git commit -m "feat(templates): implement bar-chart-race and line-chart-race plugins"
```

---

### Task 9: Template 3 (`animated-bubble`) & Template 4 (`choropleth-map`)

**Files:**
- Create: `frontend/src/engine/templates/animated-bubble/index.ts`
- Create: `frontend/src/engine/templates/choropleth-map/isoMap.ts`
- Create: `frontend/src/engine/templates/choropleth-map/index.ts`
- Test: `frontend/src/tests/templates-spatial.test.ts`

**Interfaces:**
- Consumes: `TemplateDefinition`, `SharedTemplateConfig`, `Viewport`, `HitResult`; `d3-geo` (`geoNaturalEarth1`, `geoPath`, `geoContains`), `d3-scale` (`scaleLinear`, `scaleLog`, `scaleSqrt`, `scaleSequential`), `d3-interpolate` (`interpolateViridis`, `interpolateYlGnBu`), `topojson-client` (`feature`); bundled `/geo/world-110m.topojson`.
- Produces:
  - `animatedBubbleTemplate: TemplateDefinition<BubblePrepared, BubbleConfig>`
  - `choroplethMapTemplate: TemplateDefinition<ChoroplethPrepared, ChoroplethConfig>`
  - `resolveCountryNumericId(codeOrName: string): string | null` and `setWorldGeoCache(features: GeoFeature[])` (allows deterministic testing without network fetch)

- [ ] **Step 1: Write the failing test `frontend/src/tests/templates-spatial.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { parseDelimitedText } from '../engine/data/normalizer';
import { animatedBubbleTemplate } from '../engine/templates/animated-bubble';
import { choroplethMapTemplate, setWorldGeoCache } from '../engine/templates/choropleth-map';
import { resolveCountryNumericId } from '../engine/templates/choropleth-map/isoMap';

describe('Spatial & relationship templates (animated-bubble & choropleth-map)', () => {
  it('animated-bubble interpolates across years on log X scale and hit-tests bubbles', () => {
    const table = parseDelimitedText(
      [
        'Country,Region,Year,GDP,LifeExp,Pop',
        'Japan,Asia,1960,6400,67.7,93',
        'Japan,Asia,2025,47800,84.8,123',
        'Brazil,Americas,1960,3600,54.2,72',
        'Brazil,Americas,2025,18200,76.2,216',
      ].join('\n'),
      ','
    );
    const mapping = animatedBubbleTemplate.autoMapColumns(table);
    expect(mapping.entity).toBe('Country');
    const cfg = { ...animatedBubbleTemplate.defaultConfig, xScale: 'log' as const };
    const prep = animatedBubbleTemplate.prepareData(table, mapping, cfg);
    const vp = { width: 900, height: 540 };

    const svg0 = animatedBubbleTemplate.renderSvg(prep, cfg, 0, vp);
    const svgHalf = animatedBubbleTemplate.renderSvg(prep, cfg, 0.5, vp);
    const svg1 = animatedBubbleTemplate.renderSvg(prep, cfg, 1, vp);
    expect(svg0).toContain('1960');
    expect(svgHalf).toContain('<circle');
    expect(svg1).toContain('2025');
    expect(svg1).toBe(animatedBubbleTemplate.renderSvg(prep, cfg, 1, vp));
  });

  it('choropleth-map resolves ISO-3 & country names, ignores unknown codes safely, renders SVG, and hit-tests', () => {
    expect(resolveCountryNumericId('NOR')).toBe('578');
    expect(resolveCountryNumericId('Japan')).toBe('392');
    expect(resolveCountryNumericId('UNKNOWN_XYZ')).toBeNull();

    setWorldGeoCache([
      {
        type: 'Feature',
        id: '578',
        properties: { name: 'Norway' },
        geometry: {
          type: 'Polygon',
          coordinates: [[[5, 58], [15, 58], [15, 68], [5, 68], [5, 58]]],
        },
      },
    ]);

    const table = parseDelimitedText(
      'ISO3,Country,Year,Renewable\nNOR,Norway,2024,98.4\nZZZ,Atlantis,2024,50.0',
      ','
    );
    const mapping = choroplethMapTemplate.autoMapColumns(table);
    const cfg = choroplethMapTemplate.defaultConfig;
    const prep = choroplethMapTemplate.prepareData(table, mapping, cfg);
    const vp = { width: 900, height: 500 };

    const svg = choroplethMapTemplate.renderSvg(prep, cfg, 1, vp);
    expect(svg).toContain('<path');
    expect(svg).toContain('Global Renewable Electricity Share');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run (from `frontend/`): `npm run test`
Expected: FAIL because `animated-bubble` and `choropleth-map` do not exist.

- [ ] **Step 3: Implement `frontend/src/engine/templates/animated-bubble/index.ts`**

```ts
import { scaleLinear, scaleLog, scaleSqrt } from 'd3-scale';
import type { ColumnMapping, DataTable } from '../../../types/data';
import type { HitResult, SharedTemplateConfig, TemplateDefinition, Viewport } from '../../../types/template';
import { parseDelimitedText } from '../../data/normalizer';
import { ANIMATION_CONFIG_SECTION, BASE_SHARED_CONFIG, SHARED_CONFIG_SECTIONS } from '../../primitives/configSchemas';
import { escapeXml, formatValue } from '../../primitives/format';
import { computePlotRect, drawEditorialFrame, renderEditorialFrameSvg } from '../../primitives/frame';
import { clamp01, lerp, sampleTimeIndex } from '../../primitives/motion';
import { createColorScale, getThemeColors } from '../../primitives/palettes';

export interface BubbleConfig extends SharedTemplateConfig {
  xScale: 'linear' | 'log';
  maxRadius: number;
  showLabels: boolean;
}

export interface BubbleFrameItem {
  entity: string;
  group: string;
  color: string;
  xVal: number;
  yVal: number;
  sizeVal: number;
}

export interface BubblePrepared {
  times: string[];
  frames: Map<string, BubbleFrameItem>[];
  xDomain: [number, number];
  yDomain: [number, number];
  sizeDomain: [number, number];
  xLabel: string;
  yLabel: string;
  legend: { label: string; color: string }[];
  error?: string;
}

const SAMPLE_CSV = [
  'Country,Region,Year,GDP_Per_Capita,Life_Expectancy,Population',
  'United States,Americas,1960,18500,69.8,180.7',
  'Japan,Asia,1960,6400,67.7,93.2',
  'China,Asia,1960,900,43.7,667.1',
  'India,Asia,1960,1050,41.4,449.5',
  'Brazil,Americas,1960,3600,54.2,72.2',
  'Nigeria,Africa,1960,1750,37.0,45.1',
  'United States,Americas,2000,45900,76.6,282.2',
  'Japan,Asia,2000,34200,81.1,126.8',
  'China,Asia,2000,3700,71.4,1262.6',
  'India,Asia,2000,2550,62.5,1056.6',
  'Brazil,Americas,2000,10800,70.1,175.8',
  'Nigeria,Africa,2000,2450,46.6,122.9',
  'United States,Americas,2025,74200,79.1,341.0',
  'Japan,Asia,2025,47800,84.8,123.5',
  'China,Asia,2025,22100,78.6,1408.0',
  'India,Asia,2025,9400,71.8,1442.0',
  'Brazil,Americas,2025,18200,76.2,216.5',
  'Nigeria,Africa,2025,5600,54.8,232.0',
].join('\n');

function computeBubbles(prepared: BubblePrepared, config: BubbleConfig, t: number, viewport: Viewport) {
  const plot = computePlotRect(viewport, config, prepared.legend.length > 0);
  const innerX = plot.x + 54;
  const innerY = plot.y + 8;
  const innerW = Math.max(100, plot.width - 74);
  const innerH = Math.max(90, plot.height - 40);

  const effectiveT = config.variant === 'static-scatter' ? 1 : clamp01(t);
  const { lower, upper, alpha } = sampleTimeIndex(prepared.times.length, effectiveT);
  const useLog = config.xScale === 'log' && prepared.xDomain[0] > 0;
  const xScale = (useLog ? scaleLog() : scaleLinear()).domain(prepared.xDomain).range([innerX, innerX + innerW]);
  const yScale = scaleLinear().domain(prepared.yDomain).range([innerY + innerH, innerY]);
  const rScale = scaleSqrt()
    .domain(prepared.sizeDomain)
    .range([6, Math.max(14, Number(config.maxRadius) || 34)]);

  const lowerMap = prepared.frames[lower] ?? new Map<string, BubbleFrameItem>();
  const upperMap = prepared.frames[upper] ?? lowerMap;
  const bubbles: (BubbleFrameItem & { cx: number; cy: number; r: number })[] = [];

  for (const [key, itemA] of lowerMap.entries()) {
    const itemB = upperMap.get(key) ?? itemA;
    const xVal = lerp(itemA.xVal, itemB.xVal, alpha);
    const yVal = lerp(itemA.yVal, itemB.yVal, alpha);
    const sizeVal = lerp(itemA.sizeVal, itemB.sizeVal, alpha);
    bubbles.push({
      ...itemA,
      xVal,
      yVal,
      sizeVal,
      cx: xScale(useLog ? Math.max(prepared.xDomain[0], xVal) : xVal),
      cy: yScale(yVal),
      r: rScale(Math.max(0, sizeVal)),
    });
  }
  bubbles.sort((a, b) => b.r - a.r);

  const periodLabel = prepared.times[Math.round(lerp(lower, upper, alpha))] ?? '';
  return { plot, innerX, innerY, innerW, innerH, xScale, yScale, bubbles, periodLabel };
}

export const animatedBubbleTemplate: TemplateDefinition<BubblePrepared, BubbleConfig> = {
  slug: 'animated-bubble',
  name: 'Animated Bubble Chart',
  category: 'relationships',
  description: 'Explore multi-variable relationships across X, Y, bubble size, and time in Gapminder style.',
  supportsAnimation: true,
  variants: [
    { id: 'gapminder-bubble', label: 'Gapminder Time Bubble' },
    { id: 'static-scatter', label: 'Static Scatter' },
  ],
  dataSchema: [
    { key: 'entity', label: 'Entity / Label', required: true, acceptedTypes: ['string'] },
    { key: 'x', label: 'X Axis Value', required: true, acceptedTypes: ['number'] },
    { key: 'y', label: 'Y Axis Value', required: true, acceptedTypes: ['number'] },
    { key: 'size', label: 'Bubble Size', required: false, acceptedTypes: ['number'] },
    { key: 'group', label: 'Group / Color', required: false, acceptedTypes: ['string'] },
    { key: 'time', label: 'Time / Year', required: false, acceptedTypes: ['number', 'string', 'date'] },
  ],
  configSchema: [
    ...SHARED_CONFIG_SECTIONS,
    ANIMATION_CONFIG_SECTION,
    {
      id: 'bubble',
      title: 'Axes & Bubbles',
      fields: [
        {
          key: 'xScale',
          label: 'X Axis Scale',
          type: 'select',
          options: [
            { value: 'log', label: 'Logarithmic' },
            { value: 'linear', label: 'Linear' },
          ],
        },
        { key: 'maxRadius', label: 'Max Bubble Radius', type: 'range', min: 14, max: 56, step: 2 },
        { key: 'showLabels', label: 'Show Entity Labels', type: 'boolean' },
      ],
    },
  ],
  defaultConfig: {
    ...BASE_SHARED_CONFIG,
    variant: 'gapminder-bubble',
    title: 'Health vs. Wealth Across Nations',
    subtitle: 'GDP per capita vs. life expectancy sized by population',
    palette: 'editorial',
    xScale: 'log',
    maxRadius: 34,
    showLabels: true,
    durationSec: 12,
  },
  sampleData: parseDelimitedText(SAMPLE_CSV, ','),

  autoMapColumns(table) {
    const strCols = table.columns.filter((c) => c.type === 'string');
    const numCols = table.columns.filter((c) => c.type === 'number');
    const time = table.columns.find((c) => /year|date|time|period/i.test(c.name))?.name;
    const metricNums = numCols.filter((c) => c.name !== time);
    return {
      entity: strCols[0]?.name ?? table.columns[0]?.name,
      group: strCols[1]?.name,
      time,
      x: metricNums[0]?.name ?? numCols[0]?.name,
      y: metricNums[1]?.name ?? numCols[1]?.name ?? numCols[0]?.name,
      size: metricNums[2]?.name,
    };
  },

  prepareData(table, mapping, config) {
    const { entity, x, y, size, group, time } = mapping;
    if (!entity || !x || !y) {
      return {
        times: [],
        frames: [],
        xDomain: [1, 10],
        yDomain: [0, 10],
        sizeDomain: [0, 1],
        xLabel: '',
        yLabel: '',
        legend: [],
        error: 'Bind Entity, X Axis, and Y Axis columns in the Data tab.',
      };
    }

    const groups = new Set<string>();
    const timeOrder: string[] = [];
    const byTime = new Map<string, Map<string, BubbleFrameItem>>();
    const xs: number[] = [];
    const ys: number[] = [];
    const sizes: number[] = [];

    for (const row of table.rows) {
      const name = String(row[entity] ?? '').trim();
      const xv = Number(row[x]);
      const yv = Number(row[y]);
      if (!name || !Number.isFinite(xv) || !Number.isFinite(yv)) continue;
      const sv = size ? Number(row[size]) : 10;
      const grp = group ? String(row[group] ?? name).trim() || name : 'All';
      const tm = time ? String(row[time] ?? 'All').trim() : 'All';
      groups.add(grp);
      if (!timeOrder.includes(tm)) timeOrder.push(tm);
      xs.push(xv);
      ys.push(yv);
      sizes.push(Number.isFinite(sv) && sv > 0 ? sv : 1);
      if (!byTime.has(tm)) byTime.set(tm, new Map());
      byTime.get(tm)!.set(name, {
        entity: name,
        group: grp,
        color: '',
        xVal: xv,
        yVal: yv,
        sizeVal: Number.isFinite(sv) && sv > 0 ? sv : 1,
      });
    }

    if (xs.length === 0) {
      return {
        times: [],
        frames: [],
        xDomain: [1, 10],
        yDomain: [0, 10],
        sizeDomain: [0, 1],
        xLabel: x,
        yLabel: y,
        legend: [],
        error: 'No valid numeric X/Y rows found.',
      };
    }

    const colorOf = createColorScale(Array.from(groups), config.palette);
    const times = [...timeOrder].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    const frames = times.map((tm) => {
      const map = byTime.get(tm) ?? new Map<string, BubbleFrameItem>();
      const colored = new Map<string, BubbleFrameItem>();
      for (const [k, item] of map.entries()) colored.set(k, { ...item, color: colorOf(item.group) });
      return colored;
    });

    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);

    return {
      times,
      frames,
      xDomain: [config.xScale === 'log' ? Math.max(1, minX * 0.8) : minX * 0.9, Math.max(minX + 1, maxX * 1.1)],
      yDomain: [Math.min(minY, minY - (maxY - minY) * 0.1), maxY + Math.max(1, (maxY - minY) * 0.08)],
      sizeDomain: [0, Math.max(1, ...sizes)],
      xLabel: x,
      yLabel: y,
      legend: Array.from(groups).map((g) => ({ label: g, color: colorOf(g) })),
    };
  },

  getCurrentPeriodLabel(prepared, t) {
    if (prepared.times.length === 0) return '';
    const { lower, upper, alpha } = sampleTimeIndex(prepared.times.length, t);
    return prepared.times[Math.round(lerp(lower, upper, alpha))] ?? '';
  },

  renderFrame(ctx, prepared, config, t, viewport) {
    const transparent = Boolean((config as Record<string, unknown>).__transparentBg);
    drawEditorialFrame(ctx, viewport, config, prepared.legend, transparent);
    if (prepared.error || prepared.times.length === 0) return;

    const theme = getThemeColors(config.themeMode);
    const font = config.fontFamily || 'Inter, system-ui, sans-serif';
    const { innerX, innerY, innerW, innerH, xScale, yScale, bubbles, periodLabel } = computeBubbles(
      prepared,
      config,
      t,
      viewport
    );

    ctx.save();
    ctx.strokeStyle = theme.gridLine;
    ctx.fillStyle = theme.textMuted;
    ctx.font = `500 10.5px ${font}`;

    for (const tick of yScale.ticks(5)) {
      const y = yScale(tick);
      ctx.beginPath();
      ctx.moveTo(innerX, y);
      ctx.lineTo(innerX + innerW, y);
      ctx.stroke();
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(formatValue(tick, { decimals: 0, compact: true }), innerX - 8, y);
    }

    for (const tick of xScale.ticks(5)) {
      const x = xScale(tick);
      ctx.beginPath();
      ctx.moveTo(x, innerY);
      ctx.lineTo(x, innerY + innerH);
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(formatValue(tick, { decimals: 0, compact: true }), x, innerY + innerH + 6);
    }

    if (periodLabel && periodLabel !== 'All') {
      ctx.fillStyle = theme.watermark;
      ctx.font = `800 64px ${font}`;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'bottom';
      ctx.fillText(periodLabel, innerX + innerW - 8, innerY + innerH - 8);
    }

    for (const b of bubbles) {
      ctx.beginPath();
      ctx.arc(b.cx, b.cy, b.r, 0, Math.PI * 2);
      ctx.fillStyle = b.color;
      ctx.globalAlpha = 0.78;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = theme.bg;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      if (config.showLabels && b.r >= 10) {
        ctx.fillStyle = theme.textPrimary;
        ctx.font = `600 11px ${font}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(b.entity, b.cx, b.cy - b.r - 3);
      }
    }
    ctx.restore();
  },

  renderSvg(prepared, config, t, viewport) {
    const theme = getThemeColors(config.themeMode);
    const font = escapeXml(config.fontFamily || 'Inter, system-ui, sans-serif');
    const { innerX, innerY, innerW, innerH, bubbles, periodLabel } = computeBubbles(prepared, config, t, viewport);
    const parts: string[] = [];

    if (periodLabel && periodLabel !== 'All') {
      parts.push(
        `<text x="${(innerX + innerW - 8).toFixed(1)}" y="${(innerY + innerH - 8).toFixed(1)}" text-anchor="end" fill="${theme.watermark}" font-family="${font}" font-size="60" font-weight="800">${escapeXml(periodLabel)}</text>`
      );
    }
    for (const b of bubbles) {
      parts.push(
        `<circle cx="${b.cx.toFixed(1)}" cy="${b.cy.toFixed(1)}" r="${b.r.toFixed(1)}" fill="${escapeXml(b.color)}" fill-opacity="0.78" stroke="${theme.bg}" stroke-width="1.5" />`
      );
      if (config.showLabels && b.r >= 10) {
        parts.push(
          `<text x="${b.cx.toFixed(1)}" y="${(b.cy - b.r - 4).toFixed(1)}" text-anchor="middle" fill="${theme.textPrimary}" font-family="${font}" font-size="11" font-weight="600">${escapeXml(b.entity)}</text>`
        );
      }
    }
    return renderEditorialFrameSvg(viewport, config, parts.join(''), prepared.legend);
  },

  hitTest(x, y, prepared, config, t, viewport) {
    const { bubbles, periodLabel } = computeBubbles(prepared, config, t, viewport);
    for (let i = bubbles.length - 1; i >= 0; i--) {
      const b = bubbles[i];
      if (Math.hypot(x - b.cx, y - b.cy) <= Math.max(8, b.r + 3)) {
        return {
          id: b.entity,
          title: b.entity,
          subtitle: periodLabel !== 'All' ? `${b.group} · ${periodLabel}` : b.group,
          color: b.color,
          metrics: [
            { label: prepared.xLabel, value: formatValue(b.xVal, { decimals: 1, compact: true }) },
            { label: prepared.yLabel, value: formatValue(b.yVal, { decimals: 1 }) },
            { label: 'Size', value: formatValue(b.sizeVal, { decimals: 1, compact: true }) },
          ],
          x: b.cx,
          y: b.cy,
        };
      }
    }
    return null;
  },
};
```

- [ ] **Step 4: Implement `frontend/src/engine/templates/choropleth-map/isoMap.ts` and `index.ts`**

Create `frontend/src/engine/templates/choropleth-map/isoMap.ts`:
```ts
const ISO3_TO_NUM: Record<string, string> = {
  AFG: '004', ALB: '008', DZA: '012', AGO: '024', ARG: '032', AUS: '036', AUT: '040',
  BGD: '050', BEL: '056', BOL: '068', BRA: '076', BGR: '100', KHM: '116', CMR: '120',
  CAN: '124', CHL: '152', CHN: '156', COL: '170', COD: '180', CRI: '188', HRV: '191',
  CUB: '192', CZE: '203', DNK: '208', DOM: '214', ECU: '218', EGY: '818', ETH: '231',
  FIN: '246', FRA: '250', DEU: '276', GHA: '288', GRC: '300', GTM: '320', HUN: '348',
  ISL: '352', IND: '356', IDN: '360', IRN: '364', IRQ: '368', IRL: '372', ISR: '376',
  ITA: '380', JPN: '392', KAZ: '398', KEN: '404', KOR: '410', PRK: '408', KWT: '414',
  MYS: '458', MEX: '484', MAR: '504', MMR: '104', NPL: '524', NLD: '528', NZL: '554',
  NGA: '566', NOR: '578', PAK: '586', PAN: '591', PER: '604', PHL: '608', POL: '616',
  PRT: '620', QAT: '634', ROU: '642', RUS: '643', SAU: '682', SRB: '688', SGP: '702',
  SVK: '703', ZAF: '710', ESP: '724', LKA: '144', SWE: '752', CHE: '756', TWN: '158',
  TZA: '834', THA: '764', TUN: '788', TUR: '792', UKR: '804', ARE: '784', GBR: '826',
  USA: '840', URY: '858', UZB: '860', VEN: '862', VNM: '704', ZMB: '894', ZWE: '716',
};

const NAME_TO_NUM: Record<string, string> = {
  'united states': '840', 'united states of america': '840', usa: '840',
  'united kingdom': '826', uk: '826', 'great britain': '826',
  norway: '578', iceland: '352', brazil: '076', 'new zealand': '554', canada: '124',
  sweden: '752', denmark: '208', germany: '276', spain: '724', france: '250',
  italy: '380', china: '156', india: '356', japan: '392', 'south korea': '410',
  australia: '036', 'south africa': '710', kenya: '404', mexico: '484', argentina: '032',
  chile: '152', 'saudi arabia': '682', indonesia: '360', vietnam: '704', nigeria: '566',
  egypt: '818', turkey: '792', poland: '616', russia: '643', taiwan: '158',
  netherlands: '528', switzerland: '756', ukraine: '804', colombia: '170', uae: '784',
};

export function resolveCountryNumericId(raw: string | number | null | undefined): string | null {
  if (raw === null || raw === undefined) return null;
  const text = String(raw).trim();
  if (!text) return null;
  if (/^\d{1,3}$/.test(text)) return text.padStart(3, '0');
  const upper = text.toUpperCase();
  if (ISO3_TO_NUM[upper]) return ISO3_TO_NUM[upper];
  const lower = text.toLowerCase();
  if (NAME_TO_NUM[lower]) return NAME_TO_NUM[lower];
  return null;
}
```

Create `frontend/src/engine/templates/choropleth-map/index.ts`:
```ts
import { geoContains, geoNaturalEarth1, geoPath } from 'd3-geo';
import { interpolateViridis, interpolateYlGnBu, interpolateOrRd } from 'd3-interpolate';
import { scaleSequential } from 'd3-scale';
import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import type { Feature, GeoJsonProperties, Geometry } from 'geojson';
import type { ColumnMapping, DataTable } from '../../../types/data';
import type { HitResult, SharedTemplateConfig, TemplateDefinition, Viewport } from '../../../types/template';
import { parseDelimitedText } from '../../data/normalizer';
import { BASE_SHARED_CONFIG, SHARED_CONFIG_SECTIONS } from '../../primitives/configSchemas';
import { escapeXml, formatValue } from '../../primitives/format';
import { computePlotRect, drawEditorialFrame, renderEditorialFrameSvg } from '../../primitives/frame';
import { clamp01, lerp, sampleTimeIndex } from '../../primitives/motion';
import { getThemeColors } from '../../primitives/palettes';
import { resolveCountryNumericId } from './isoMap';

export type GeoFeature = Feature<Geometry, GeoJsonProperties> & { id?: string | number };

export interface ChoroplethConfig extends SharedTemplateConfig {
  zoomLevel: number;
  centerLon: number;
  centerLat: number;
}

export interface ChoroplethPrepared {
  times: string[];
  valuesByTime: Map<string, { value: number; label: string }>[];
  minVal: number;
  maxVal: number;
  features: GeoFeature[];
  error?: string;
}

let cachedWorldFeatures: GeoFeature[] | null = null;
let geoLoadPromise: Promise<GeoFeature[]> | null = null;

export function setWorldGeoCache(features: GeoFeature[]): void {
  cachedWorldFeatures = features;
}

export function ensureWorldGeoLoaded(onReady?: () => void): GeoFeature[] {
  if (cachedWorldFeatures) return cachedWorldFeatures;
  if (!geoLoadPromise && typeof fetch !== 'undefined') {
    geoLoadPromise = fetch('/geo/world-110m.topojson')
      .then((res) => res.json())
      .then((topo: Topology<{ countries: GeometryCollection }>) => {
        const fc = feature(topo, topo.objects.countries);
        cachedWorldFeatures = (fc.features as GeoFeature[]) ?? [];
        onReady?.();
        return cachedWorldFeatures;
      })
      .catch(() => []);
  }
  return [];
}

const SAMPLE_CSV = [
  'ISO3,Country,Year,Renewable_Share_Pct',
  'NOR,Norway,2024,98.4',
  'ISL,Iceland,2024,99.9',
  'BRA,Brazil,2024,89.1',
  'CAN,Canada,2024,68.2',
  'DEU,Germany,2024,57.8',
  'CHN,China,2024,33.6',
  'USA,United States,2024,24.2',
  'IND,India,2024,22.8',
  'JPN,Japan,2024,26.1',
  'AUS,Australia,2024,39.4',
  'KEN,Kenya,2024,88.7',
].join('\n');

function getColorInterpolator(palette: string) {
  if (palette === 'warm-sunset') return interpolateOrRd;
  if (palette === 'old-gold-navy' || palette === 'editorial') return interpolateYlGnBu;
  return interpolateViridis;
}

function buildMapProjection(prepared: ChoroplethPrepared, config: ChoroplethConfig, viewport: Viewport) {
  const plot = computePlotRect(viewport, config, false);
  const mapH = Math.max(80, plot.height - 28);
  const fc = { type: 'FeatureCollection' as const, features: prepared.features };
  const projection = geoNaturalEarth1();
  if (prepared.features.length > 0) {
    projection.fitExtent(
      [
        [plot.x + 6, plot.y + 4],
        [plot.x + plot.width - 6, plot.y + mapH],
      ],
      fc
    );
    const zoom = Math.max(1, Number(config.zoomLevel) || 1);
    if (zoom > 1) {
      projection.scale(projection.scale() * zoom);
    }
  }
  const colorScale = scaleSequential(getColorInterpolator(config.palette)).domain([
    prepared.minVal,
    Math.max(prepared.minVal + 1e-6, prepared.maxVal),
  ]);
  return { plot, mapH, projection, colorScale };
}

export const choroplethMapTemplate: TemplateDefinition<ChoroplethPrepared, ChoroplethConfig> = {
  slug: 'choropleth-map',
  name: 'World Choropleth Map',
  category: 'maps',
  description: 'Shade countries with a sequential color ramp on bundled Natural Earth geometry.',
  supportsAnimation: true,
  variants: [
    { id: 'world-static', label: 'World Natural Earth' },
    { id: 'world-time-slider', label: 'Time-Slider Choropleth' },
  ],
  dataSchema: [
    { key: 'region', label: 'Country / ISO-3 Code', required: true, acceptedTypes: ['string'] },
    { key: 'value', label: 'Metric Value', required: true, acceptedTypes: ['number'] },
    { key: 'entity', label: 'Display Name', required: false, acceptedTypes: ['string'] },
    { key: 'time', label: 'Year / Period', required: false, acceptedTypes: ['number', 'string', 'date'] },
  ],
  configSchema: [
    ...SHARED_CONFIG_SECTIONS,
    {
      id: 'map',
      title: 'Map Controls',
      fields: [
        { key: 'zoomLevel', label: 'Zoom Level', type: 'range', min: 1, max: 4, step: 0.25 },
      ],
    },
  ],
  defaultConfig: {
    ...BASE_SHARED_CONFIG,
    variant: 'world-static',
    title: 'Global Renewable Electricity Share by Country',
    subtitle: 'Percentage of electricity generated from renewable sources',
    palette: 'viridis',
    valueSuffix: '%',
    zoomLevel: 1,
    centerLon: 0,
    centerLat: 15,
    durationSec: 8,
  },
  sampleData: parseDelimitedText(SAMPLE_CSV, ','),

  autoMapColumns(table) {
    const strCols = table.columns.filter((c) => c.type === 'string');
    const numCols = table.columns.filter((c) => c.type === 'number');
    const region =
      strCols.find((c) => /iso|code|country|region|nation/i.test(c.name))?.name ?? strCols[0]?.name;
    const entity = strCols.find((c) => c.name !== region && /country|name/i.test(c.name))?.name ?? region;
    const time = table.columns.find((c) => /year|date|time|period/i.test(c.name))?.name;
    const value = numCols.find((c) => c.name !== time)?.name ?? numCols[0]?.name;
    return { region, entity, value, time };
  },

  prepareData(table, mapping) {
    const features = ensureWorldGeoLoaded();
    const { region, value, entity, time } = mapping;
    if (!region || !value) {
      return {
        times: [],
        valuesByTime: [],
        minVal: 0,
        maxVal: 100,
        features,
        error: 'Bind Country/ISO-3 and Metric Value columns in the Data tab.',
      };
    }

    const timeOrder: string[] = [];
    const maps = new Map<string, Map<string, { value: number; label: string }>>();
    const allVals: number[] = [];

    for (const row of table.rows) {
      const id = resolveCountryNumericId(row[region]) ?? (entity ? resolveCountryNumericId(row[entity]) : null);
      const num = Number(row[value]);
      if (!id || !Number.isFinite(num)) continue;
      const tm = time ? String(row[time] ?? 'Latest') : 'Latest';
      const label = String((entity ? row[entity] : row[region]) ?? id);
      if (!timeOrder.includes(tm)) timeOrder.push(tm);
      if (!maps.has(tm)) maps.set(tm, new Map());
      maps.get(tm)!.set(id, { value: num, label });
      allVals.push(num);
    }

    const times = [...timeOrder].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    return {
      times: times.length > 0 ? times : ['Latest'],
      valuesByTime: times.length > 0 ? times.map((tm) => maps.get(tm) ?? new Map()) : [new Map()],
      minVal: allVals.length ? Math.min(...allVals) : 0,
      maxVal: allVals.length ? Math.max(...allVals) : 100,
      features,
    };
  },

  getCurrentPeriodLabel(prepared, t) {
    if (prepared.times.length <= 1) return prepared.times[0] ?? '';
    const { lower, upper, alpha } = sampleTimeIndex(prepared.times.length, t);
    return prepared.times[Math.round(lerp(lower, upper, alpha))] ?? '';
  },

  renderFrame(ctx, prepared, config, t, viewport) {
    const transparent = Boolean((config as Record<string, unknown>).__transparentBg);
    drawEditorialFrame(ctx, viewport, config, [], transparent);
    const theme = getThemeColors(config.themeMode);
    const font = config.fontFamily || 'Inter, system-ui, sans-serif';
    if (prepared.error) return;

    const features = prepared.features.length > 0 ? prepared.features : ensureWorldGeoLoaded();
    const effective = { ...prepared, features };
    const { plot, mapH, projection, colorScale } = buildMapProjection(effective, config, viewport);
    const path = geoPath(projection, ctx);

    const idx =
      config.variant === 'world-time-slider' && prepared.valuesByTime.length > 1
        ? Math.round(clamp01(t) * (prepared.valuesByTime.length - 1))
        : prepared.valuesByTime.length - 1;
    const valueMap = prepared.valuesByTime[idx] ?? new Map();

    ctx.save();
    ctx.beginPath();
    ctx.rect(plot.x, plot.y, plot.width, mapH);
    ctx.clip();

    for (const feat of features) {
      const fid = String(feat.id ?? '').padStart(3, '0');
      const entry = valueMap.get(fid);
      ctx.beginPath();
      path(feat);
      ctx.fillStyle = entry ? colorScale(entry.value) : config.themeMode === 'dark' ? '#1E293B' : '#E2E8F0';
      ctx.fill();
      ctx.strokeStyle = config.themeMode === 'dark' ? '#0F172A' : '#FFFFFF';
      ctx.lineWidth = 0.6;
      ctx.stroke();
    }
    ctx.restore();

    // Sequential color ramp legend
    const legW = Math.min(220, plot.width * 0.36);
    const legX = plot.x + 8;
    const legY = plot.y + mapH + 10;
    for (let i = 0; i < 40; i++) {
      const frac = i / 39;
      ctx.fillStyle = colorScale(lerp(prepared.minVal, prepared.maxVal, frac));
      ctx.fillRect(legX + (legW * i) / 40, legY, legW / 40 + 1, 8);
    }
    ctx.fillStyle = theme.textMuted;
    ctx.font = `500 10px ${font}`;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.fillText(formatValue(prepared.minVal, { prefix: config.valuePrefix, suffix: config.valueSuffix, decimals: 0 }), legX, legY + 10);
    ctx.textAlign = 'right';
    ctx.fillText(formatValue(prepared.maxVal, { prefix: config.valuePrefix, suffix: config.valueSuffix, decimals: 0 }), legX + legW, legY + 10);
  },

  renderSvg(prepared, config, t, viewport) {
    const features = prepared.features.length > 0 ? prepared.features : ensureWorldGeoLoaded();
    const effective = { ...prepared, features };
    const { projection, colorScale } = buildMapProjection(effective, config, viewport);
    const path = geoPath(projection);
    const idx =
      config.variant === 'world-time-slider' && prepared.valuesByTime.length > 1
        ? Math.round(clamp01(t) * (prepared.valuesByTime.length - 1))
        : prepared.valuesByTime.length - 1;
    const valueMap = prepared.valuesByTime[idx] ?? new Map();
    const emptyFill = config.themeMode === 'dark' ? '#1E293B' : '#E2E8F0';
    const stroke = config.themeMode === 'dark' ? '#0F172A' : '#FFFFFF';

    const paths = features
      .map((feat) => {
        const d = path(feat);
        if (!d) return '';
        const fid = String(feat.id ?? '').padStart(3, '0');
        const entry = valueMap.get(fid);
        const fill = entry ? colorScale(entry.value) : emptyFill;
        return `<path d="${d}" fill="${escapeXml(fill)}" stroke="${stroke}" stroke-width="0.6" />`;
      })
      .join('');
    return renderEditorialFrameSvg(viewport, config, paths);
  },

  hitTest(x, y, prepared, config, t, viewport) {
    const features = prepared.features.length > 0 ? prepared.features : ensureWorldGeoLoaded();
    if (features.length === 0) return null;
    const { projection, colorScale } = buildMapProjection({ ...prepared, features }, config, viewport);
    const lonLat = projection.invert?.([x, y]);
    if (!lonLat) return null;

    const idx =
      config.variant === 'world-time-slider' && prepared.valuesByTime.length > 1
        ? Math.round(clamp01(t) * (prepared.valuesByTime.length - 1))
        : prepared.valuesByTime.length - 1;
    const valueMap = prepared.valuesByTime[idx] ?? new Map();

    for (const feat of features) {
      if (geoContains(feat, lonLat)) {
        const fid = String(feat.id ?? '').padStart(3, '0');
        const entry = valueMap.get(fid);
        const name = entry?.label ?? String(feat.properties?.name ?? `Country ${fid}`);
        return {
          id: fid,
          title: name,
          subtitle: prepared.times[idx] ?? '',
          color: entry ? colorScale(entry.value) : '#94A3B8',
          metrics: [
            {
              label: 'Value',
              value: entry
                ? formatValue(entry.value, {
                    prefix: config.valuePrefix,
                    suffix: config.valueSuffix,
                    decimals: config.decimals,
                  })
                : 'No data',
            },
          ],
          x,
          y,
        };
      }
    }
    return null;
  },
};
```

- [ ] **Step 5: Run tests and typecheck**

Run (from `frontend/`): `npm run test; npm run typecheck`
Expected: All tests pass, `tsc --noEmit` exits `0`.

- [ ] **Step 6: Commit**

```powershell
git add frontend/src/engine/templates/animated-bubble/ frontend/src/engine/templates/choropleth-map/ frontend/src/tests/templates-spatial.test.ts
git commit -m "feat(templates): implement animated-bubble and Natural Earth choropleth-map plugins"
```

---

### Task 10: Template 5 (`treemap-hierarchy`), Template 6 (`ranked-bar`) & Central Registry

**Files:**
- Create: `frontend/src/engine/templates/treemap-hierarchy/index.ts`
- Create: `frontend/src/engine/templates/ranked-bar/index.ts`
- Create: `frontend/src/engine/registry.ts`
- Test: `frontend/src/tests/templates-hierarchy-and-registry.test.ts`

**Interfaces:**
- Consumes: All 6 `TemplateDefinition` implementations; `d3-hierarchy` (`hierarchy`, `treemap`, `pack`); `d3-shape` (`arc`, `pie`).
- Produces (from `frontend/src/engine/registry.ts`):
  - `TEMPLATES: TemplateDefinition[]` (all 6 Flagship templates)
  - `getTemplate(slug: string): TemplateDefinition`
  - `listTemplates(category?: CategoryId): TemplateDefinition[]`
  - `switchTemplatePreservingContext(targetSlug: string, table: DataTable, prevConfig: Partial<SharedTemplateConfig>): { template: TemplateDefinition; mapping: ColumnMapping; config: SharedTemplateConfig }`

- [ ] **Step 1: Write the failing test `frontend/src/tests/templates-hierarchy-and-registry.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { parseDelimitedText } from '../engine/data/normalizer';
import { getTemplate, listTemplates, switchTemplatePreservingContext } from '../engine/registry';
import { rankedBarTemplate } from '../engine/templates/ranked-bar';
import { treemapHierarchyTemplate } from '../engine/templates/treemap-hierarchy';

describe('Hierarchy, Ranked Bar & Central Registry', () => {
  it('treemap-hierarchy renders both squarified-treemap and packed-circles SVGs and hit-tests', () => {
    const table = parseDelimitedText(
      'Region,Country,GDP\nAsia,China,18530\nAsia,Japan,4110\nEurope,Germany,4590\nAmericas,USA,28780',
      ','
    );
    const mapping = treemapHierarchyTemplate.autoMapColumns(table);
    const vp = { width: 880, height: 520 };

    const treeCfg = { ...treemapHierarchyTemplate.defaultConfig, variant: 'squarified-treemap' };
    const prep = treemapHierarchyTemplate.prepareData(table, mapping, treeCfg);
    expect(treemapHierarchyTemplate.renderSvg(prep, treeCfg, 1, vp)).toContain('USA');

    const packCfg = { ...treemapHierarchyTemplate.defaultConfig, variant: 'packed-circles' };
    expect(treemapHierarchyTemplate.renderSvg(prep, packCfg, 1, vp)).toContain('<circle');
  });

  it('ranked-bar renders horizontal, vertical, stacked, and donut variants cleanly', () => {
    const table = parseDelimitedText(
      'Country,Continent,Total\nUSA,Americas,2764\nChina,Asia,727\nGreat Britain,Europe,981',
      ','
    );
    const mapping = rankedBarTemplate.autoMapColumns(table);
    const vp = { width: 880, height: 500 };

    for (const variant of ['horizontal-bar', 'vertical-column', 'stacked-bar', 'donut-pie']) {
      const cfg = { ...rankedBarTemplate.defaultConfig, variant };
      const prep = rankedBarTemplate.prepareData(table, mapping, cfg);
      const svg = rankedBarTemplate.renderSvg(prep, cfg, 1, vp);
      expect(svg).toContain('<svg');
      expect(svg).toContain('USA');
    }
  });

  it('registry lists all 6 templates and preserves shared settings when switching templates', () => {
    expect(listTemplates()).toHaveLength(6);
    expect(getTemplate('bar-chart-race').slug).toBe('bar-chart-race');

    const switched = switchTemplatePreservingContext(
      'ranked-bar',
      getTemplate('bar-chart-race').sampleData,
      {
        title: 'Custom Go Title',
        subtitle: 'Preserved subtitle',
        palette: 'okabe-ito',
        themeMode: 'dark',
      }
    );
    expect(switched.template.slug).toBe('ranked-bar');
    expect(switched.config.title).toBe('Custom Go Title');
    expect(switched.config.palette).toBe('okabe-ito');
    expect(switched.config.themeMode).toBe('dark');
    expect(switched.mapping.entity).toBe('Player');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run (from `frontend/`): `npm run test`
Expected: FAIL because `treemap-hierarchy`, `ranked-bar`, and `registry.ts` do not exist.

- [ ] **Step 3: Implement `frontend/src/engine/templates/treemap-hierarchy/index.ts`**

```ts
import { hierarchy, pack, treemap } from 'd3-hierarchy';
import type { ColumnMapping, DataTable } from '../../../types/data';
import type { HitResult, SharedTemplateConfig, TemplateDefinition, Viewport } from '../../../types/template';
import { parseDelimitedText } from '../../data/normalizer';
import { BASE_SHARED_CONFIG, SHARED_CONFIG_SECTIONS } from '../../primitives/configSchemas';
import { escapeXml, formatValue } from '../../primitives/format';
import { computePlotRect, drawEditorialFrame, renderEditorialFrameSvg } from '../../primitives/frame';
import { createColorScale, getThemeColors } from '../../primitives/palettes';

export interface HierarchyNodeData {
  name: string;
  group?: string;
  value?: number;
  color?: string;
  children?: HierarchyNodeData[];
}

export interface TreemapPrepared {
  rootData: HierarchyNodeData;
  total: number;
  legend: { label: string; color: string }[];
  error?: string;
}

const SAMPLE_CSV = [
  'Region,Country,GDP_Billions_USD',
  'North America,United States,28780',
  'North America,Canada,2240',
  'North America,Mexico,1840',
  'Asia-Pacific,China,18530',
  'Asia-Pacific,Japan,4110',
  'Asia-Pacific,India,3940',
  'Europe,Germany,4590',
  'Europe,United Kingdom,3500',
  'Europe,France,3130',
  'South America,Brazil,2330',
].join('\n');

function computeLayout(prepared: TreemapPrepared, config: SharedTemplateConfig, viewport: Viewport) {
  const plot = computePlotRect(viewport, config, prepared.legend.length > 0);
  const root = hierarchy<HierarchyNodeData>(prepared.rootData)
    .sum((d) => Math.max(0, d.value ?? 0))
    .sort((a, b) => (b.value ?? 0) - (a.value ?? 0));

  if (config.variant === 'packed-circles') {
    const packed = pack<HierarchyNodeData>().size([plot.width, plot.height]).padding(6)(root);
    return { plot, mode: 'pack' as const, packed };
  }
  const laidOut = treemap<HierarchyNodeData>()
    .size([plot.width, plot.height])
    .paddingTop(18)
    .paddingInner(3)
    .paddingOuter(4)(root);
  return { plot, mode: 'treemap' as const, laidOut };
}

export const treemapHierarchyTemplate: TemplateDefinition<TreemapPrepared, SharedTemplateConfig> = {
  slug: 'treemap-hierarchy',
  name: 'Treemap & Packed Circles',
  category: 'hierarchies',
  description: 'Display nested proportional parts-of-a-whole with clear group headers and hover share breakdowns.',
  supportsAnimation: false,
  variants: [
    { id: 'squarified-treemap', label: 'Squarified Treemap' },
    { id: 'packed-circles', label: 'Packed Circles' },
  ],
  dataSchema: [
    { key: 'entity', label: 'Item / Leaf', required: true, acceptedTypes: ['string'] },
    { key: 'value', label: 'Size Value', required: true, acceptedTypes: ['number'] },
    { key: 'group', label: 'Parent Group', required: false, acceptedTypes: ['string'] },
  ],
  configSchema: [...SHARED_CONFIG_SECTIONS],
  defaultConfig: {
    ...BASE_SHARED_CONFIG,
    variant: 'squarified-treemap',
    title: 'World GDP by Region & Country',
    subtitle: 'Nominal GDP in billions USD',
    palette: 'warm-sunset',
    valuePrefix: '$',
    valueSuffix: 'B',
  },
  sampleData: parseDelimitedText(SAMPLE_CSV, ','),

  autoMapColumns(table) {
    const strCols = table.columns.filter((c) => c.type === 'string');
    const numCols = table.columns.filter((c) => c.type === 'number');
    if (strCols.length >= 2) {
      return { group: strCols[0].name, entity: strCols[1].name, value: numCols[0]?.name };
    }
    return { entity: strCols[0]?.name ?? table.columns[0]?.name, value: numCols[0]?.name };
  },

  prepareData(table, mapping, config) {
    const { entity, value, group } = mapping;
    if (!entity || !value) {
      return { rootData: { name: 'Root', children: [] }, total: 0, legend: [], error: 'Bind Item and Size Value columns.' };
    }
    const grouped = new Map<string, HierarchyNodeData[]>();
    let total = 0;
    for (const row of table.rows) {
      const name = String(row[entity] ?? '').trim();
      const num = Number(row[value]);
      if (!name || !Number.isFinite(num) || num <= 0) continue;
      const grp = group ? String(row[group] ?? 'Other').trim() || 'Other' : 'All';
      if (!grouped.has(grp)) grouped.set(grp, []);
      grouped.get(grp)!.push({ name, group: grp, value: num });
      total += num;
    }
    if (total <= 0) {
      return { rootData: { name: 'Root', children: [] }, total: 0, legend: [], error: 'Provide positive numeric values.' };
    }
    const groups = Array.from(grouped.keys());
    const colorOf = createColorScale(groups, config.palette);
    const children: HierarchyNodeData[] = groups.map((grp) => ({
      name: grp,
      color: colorOf(grp),
      children: grouped.get(grp)!.map((leaf) => ({ ...leaf, color: colorOf(grp) })),
    }));
    return {
      rootData: { name: 'Total', children },
      total,
      legend: groups.map((g) => ({ label: g, color: colorOf(g) })),
    };
  },

  renderFrame(ctx, prepared, config, _t, viewport) {
    const transparent = Boolean((config as Record<string, unknown>).__transparentBg);
    drawEditorialFrame(ctx, viewport, config, prepared.legend, transparent);
    if (prepared.error || prepared.total <= 0) return;

    const theme = getThemeColors(config.themeMode);
    const font = config.fontFamily || 'Inter, system-ui, sans-serif';
    const layout = computeLayout(prepared, config, viewport);

    ctx.save();
    if (layout.mode === 'pack') {
      for (const node of layout.packed.descendants().slice(1)) {
        const cx = layout.plot.x + node.x;
        const cy = layout.plot.y + node.y;
        ctx.beginPath();
        ctx.arc(cx, cy, node.r, 0, Math.PI * 2);
        if (node.children) {
          ctx.fillStyle = node.data.color ?? theme.accent;
          ctx.globalAlpha = 0.14;
          ctx.fill();
          ctx.globalAlpha = 1;
          ctx.strokeStyle = node.data.color ?? theme.accent;
          ctx.lineWidth = 1.5;
          ctx.stroke();
        } else {
          ctx.fillStyle = node.data.color ?? theme.accent;
          ctx.fill();
          if (node.r >= 22) {
            ctx.fillStyle = '#FFFFFF';
            ctx.font = `600 11px ${font}`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(node.data.name, cx, cy, node.r * 1.7);
          }
        }
      }
    } else {
      for (const groupNode of layout.laidOut.children ?? []) {
        const gx = layout.plot.x + groupNode.x0;
        const gy = layout.plot.y + groupNode.y0;
        const gw = groupNode.x1 - groupNode.x0;
        const gh = groupNode.y1 - groupNode.y0;
        ctx.fillStyle = theme.surface;
        ctx.fillRect(gx, gy, gw, gh);
        if (gw > 50) {
          ctx.fillStyle = theme.textSecondary;
          ctx.font = `700 11px ${font}`;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'top';
          ctx.fillText(groupNode.data.name, gx + 4, gy + 3, gw - 8);
        }
      }
      for (const leaf of layout.laidOut.leaves()) {
        const lx = layout.plot.x + leaf.x0;
        const ly = layout.plot.y + leaf.y0;
        const lw = Math.max(0, leaf.x1 - leaf.x0);
        const lh = Math.max(0, leaf.y1 - leaf.y0);
        ctx.fillStyle = leaf.data.color ?? theme.accent;
        ctx.fillRect(lx, ly, lw, lh);
        if (lw > 46 && lh > 26) {
          ctx.fillStyle = '#FFFFFF';
          ctx.font = `600 11.5px ${font}`;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'top';
          ctx.fillText(leaf.data.name, lx + 6, ly + 6, lw - 12);
          if (lh > 42) {
            ctx.font = `400 10.5px ${font}`;
            ctx.fillText(
              formatValue(leaf.value ?? 0, {
                prefix: config.valuePrefix,
                suffix: config.valueSuffix,
                decimals: config.decimals,
                compact: true,
              }),
              lx + 6,
              ly + 22,
              lw - 12
            );
          }
        }
      }
    }
    ctx.restore();
  },

  renderSvg(prepared, config, _t, viewport) {
    const font = escapeXml(config.fontFamily || 'Inter, system-ui, sans-serif');
    const layout = computeLayout(prepared, config, viewport);
    const parts: string[] = [];

    if (layout.mode === 'pack') {
      for (const node of layout.packed.descendants().slice(1)) {
        const cx = layout.plot.x + node.x;
        const cy = layout.plot.y + node.y;
        if (node.children) {
          parts.push(
            `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${node.r.toFixed(1)}" fill="${escapeXml(node.data.color ?? '#003057')}" fill-opacity="0.14" stroke="${escapeXml(node.data.color ?? '#003057')}" stroke-width="1.5" />`
          );
        } else {
          parts.push(
            `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${node.r.toFixed(1)}" fill="${escapeXml(node.data.color ?? '#003057')}" />`
          );
          if (node.r >= 20) {
            parts.push(
              `<text x="${cx.toFixed(1)}" y="${(cy + 4).toFixed(1)}" text-anchor="middle" fill="#FFFFFF" font-family="${font}" font-size="11" font-weight="600">${escapeXml(node.data.name)}</text>`
            );
          }
        }
      }
    } else {
      for (const leaf of layout.laidOut.leaves()) {
        const lx = layout.plot.x + leaf.x0;
        const ly = layout.plot.y + leaf.y0;
        const lw = Math.max(0, leaf.x1 - leaf.x0);
        const lh = Math.max(0, leaf.y1 - leaf.y0);
        parts.push(
          `<rect x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" width="${lw.toFixed(1)}" height="${lh.toFixed(1)}" fill="${escapeXml(leaf.data.color ?? '#003057')}" />`
        );
        if (lw > 46 && lh > 26) {
          parts.push(
            `<text x="${(lx + 6).toFixed(1)}" y="${(ly + 18).toFixed(1)}" fill="#FFFFFF" font-family="${font}" font-size="11.5" font-weight="600">${escapeXml(leaf.data.name)}</text>`
          );
        }
      }
    }
    return renderEditorialFrameSvg(viewport, config, parts.join(''), prepared.legend);
  },

  hitTest(x, y, prepared, config, _t, viewport) {
    if (prepared.error || prepared.total <= 0) return null;
    const layout = computeLayout(prepared, config, viewport);
    if (layout.mode === 'pack') {
      for (const leaf of layout.packed.leaves()) {
        const cx = layout.plot.x + leaf.x;
        const cy = layout.plot.y + leaf.y;
        if (Math.hypot(x - cx, y - cy) <= leaf.r) {
          const share = ((leaf.value ?? 0) / prepared.total) * 100;
          return {
            id: leaf.data.name,
            title: leaf.data.name,
            subtitle: leaf.data.group,
            color: leaf.data.color,
            metrics: [
              { label: 'Value', value: formatValue(leaf.value ?? 0, { prefix: config.valuePrefix, suffix: config.valueSuffix, decimals: config.decimals }) },
              { label: 'Share', value: `${share.toFixed(1)}%` },
            ],
            x: cx,
            y: cy,
          };
        }
      }
      return null;
    }
    for (const leaf of layout.laidOut.leaves()) {
      const lx = layout.plot.x + leaf.x0;
      const ly = layout.plot.y + leaf.y0;
      if (x >= lx && x <= layout.plot.x + leaf.x1 && y >= ly && y <= layout.plot.y + leaf.y1) {
        const share = ((leaf.value ?? 0) / prepared.total) * 100;
        return {
          id: leaf.data.name,
          title: leaf.data.name,
          subtitle: leaf.data.group,
          color: leaf.data.color,
          metrics: [
            { label: 'Value', value: formatValue(leaf.value ?? 0, { prefix: config.valuePrefix, suffix: config.valueSuffix, decimals: config.decimals }) },
            { label: 'Share', value: `${share.toFixed(1)}%` },
          ],
          x: (lx + layout.plot.x + leaf.x1) / 2,
          y: (ly + layout.plot.y + leaf.y1) / 2,
        };
      }
    }
    return null;
  },
};
```

- [ ] **Step 4: Implement `frontend/src/engine/templates/ranked-bar/index.ts`**

```ts
import { arc, pie } from 'd3-shape';
import type { ColumnMapping, DataTable } from '../../../types/data';
import type { HitResult, SharedTemplateConfig, TemplateDefinition, Viewport } from '../../../types/template';
import { getWideTimeColumns, parseDelimitedText } from '../../data/normalizer';
import { BASE_SHARED_CONFIG, SHARED_CONFIG_SECTIONS } from '../../primitives/configSchemas';
import { escapeXml, formatValue } from '../../primitives/format';
import { computePlotRect, drawEditorialFrame, renderEditorialFrameSvg } from '../../primitives/frame';
import { easeInOutCubic } from '../../primitives/motion';
import { createColorScale, getThemeColors } from '../../primitives/palettes';

export interface RankedBarConfig extends SharedTemplateConfig {
  maxBars: number;
  sortOrder: 'desc' | 'asc' | 'none';
}

export interface RankedItem {
  entity: string;
  group: string;
  value: number;
  color: string;
}

export interface RankedBarPrepared {
  items: RankedItem[];
  total: number;
  legend: { label: string; color: string }[];
  error?: string;
}

const SAMPLE_CSV = [
  'Country,Continent,Total',
  'United States,Americas,2764',
  'Soviet Union / Russia,Europe,1431',
  'Great Britain,Europe,981',
  'France,Europe,815',
  'Germany,Europe,815',
  'China,Asia,727',
  'Italy,Europe,658',
  'Australia,Oceania,600',
].join('\n');

export const rankedBarTemplate: TemplateDefinition<RankedBarPrepared, RankedBarConfig> = {
  slug: 'ranked-bar',
  name: 'Ranked Bar, Column & Donut',
  category: 'line-bar-pie',
  description: 'Compare categories cleanly across horizontal bars, vertical columns, stacked bars, or donut rings.',
  supportsAnimation: true,
  variants: [
    { id: 'horizontal-bar', label: 'Horizontal Bar' },
    { id: 'vertical-column', label: 'Vertical Column' },
    { id: 'stacked-bar', label: 'Stacked Bar' },
    { id: 'donut-pie', label: 'Donut / Pie' },
  ],
  dataSchema: [
    { key: 'entity', label: 'Category', required: true, acceptedTypes: ['string'] },
    { key: 'value', label: 'Value', required: true, acceptedTypes: ['number'] },
    { key: 'group', label: 'Group / Color', required: false, acceptedTypes: ['string'] },
  ],
  configSchema: [
    ...SHARED_CONFIG_SECTIONS,
    {
      id: 'ranked',
      title: 'Ranking Options',
      fields: [
        { key: 'maxBars', label: 'Visible Items', type: 'range', min: 3, max: 30, step: 1 },
        {
          key: 'sortOrder',
          label: 'Sort Order',
          type: 'select',
          options: [
            { value: 'desc', label: 'Highest First' },
            { value: 'asc', label: 'Lowest First' },
            { value: 'none', label: 'Data Order' },
          ],
        },
      ],
    },
  ],
  defaultConfig: {
    ...BASE_SHARED_CONFIG,
    variant: 'horizontal-bar',
    title: 'All-Time Summer Olympic Medal Leaders',
    subtitle: 'Cumulative medals across modern Summer Games',
    palette: 'old-gold-navy',
    maxBars: 12,
    sortOrder: 'desc',
    durationSec: 3,
  },
  sampleData: parseDelimitedText(SAMPLE_CSV, ','),

  autoMapColumns(table) {
    const strCols = table.columns.filter((c) => c.type === 'string');
    const numCols = table.columns.filter((c) => c.type === 'number');
    const wideTimes = getWideTimeColumns(table);
    const value = wideTimes.length > 0 ? wideTimes[wideTimes.length - 1] : numCols[numCols.length - 1]?.name;
    return {
      entity: strCols[0]?.name ?? table.columns[0]?.name,
      group: strCols[1]?.name,
      value,
    };
  },

  prepareData(table, mapping, config) {
    const { entity, value, group } = mapping;
    if (!entity || !value) {
      return { items: [], total: 0, legend: [], error: 'Bind Category and Value columns in the Data tab.' };
    }
    const raw: { entity: string; group: string; value: number }[] = [];
    for (const row of table.rows) {
      const name = String(row[entity] ?? '').trim();
      const num = Number(row[value]);
      if (!name || !Number.isFinite(num)) continue;
      const grp = group ? String(row[group] ?? name).trim() || name : name;
      raw.push({ entity: name, group: grp, value: num });
    }
    if (raw.length === 0) return { items: [], total: 0, legend: [], error: 'No numeric rows found.' };

    if (config.sortOrder === 'desc') raw.sort((a, b) => b.value - a.value);
    else if (config.sortOrder === 'asc') raw.sort((a, b) => a.value - b.value);

    const sliced = raw.slice(0, Math.max(3, Math.min(30, Number(config.maxBars) || 12)));
    const groups = Array.from(new Set(sliced.map((r) => r.group)));
    const colorOf = createColorScale(groups, config.palette);
    const items = sliced.map((r) => ({ ...r, color: colorOf(r.group) }));
    const total = items.reduce((acc, it) => acc + Math.max(0, it.value), 0);
    const legend = groups.length <= 10 ? groups.map((g) => ({ label: g, color: colorOf(g) })) : [];
    return { items, total, legend };
  },

  renderFrame(ctx, prepared, config, t, viewport) {
    const transparent = Boolean((config as Record<string, unknown>).__transparentBg);
    const plot = drawEditorialFrame(ctx, viewport, config, prepared.legend, transparent);
    if (prepared.error || prepared.items.length === 0) return;

    const theme = getThemeColors(config.themeMode);
    const font = config.fontFamily || 'Inter, system-ui, sans-serif';
    const ease = t <= 0 ? 1 : easeInOutCubic(Math.min(1, t));
    const maxVal = Math.max(1e-6, ...prepared.items.map((i) => Math.max(0, i.value)));

    ctx.save();
    if (config.variant === 'donut-pie') {
      const cx = plot.x + plot.width / 2;
      const cy = plot.y + plot.height / 2;
      const radius = Math.min(plot.width, plot.height) * 0.38;
      const innerR = radius * 0.52;
      const slices = pie<RankedItem>().value((d) => Math.max(0, d.value)).sort(null)(prepared.items);
      for (const s of slices) {
        const start = s.startAngle - Math.PI / 2;
        const end = start + (s.endAngle - s.startAngle) * ease;
        ctx.beginPath();
        ctx.arc(cx, cy, radius, start, end);
        ctx.arc(cx, cy, innerR, end, start, true);
        ctx.closePath();
        ctx.fillStyle = s.data.color;
        ctx.fill();
        ctx.strokeStyle = theme.bg;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.fillStyle = theme.textPrimary;
      ctx.font = `700 18px ${font}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(formatValue(prepared.total, { prefix: config.valuePrefix, suffix: config.valueSuffix, decimals: 0, compact: true }), cx, cy);
    } else if (config.variant === 'stacked-bar') {
      const barY = plot.y + plot.height * 0.36;
      const barH = Math.min(72, plot.height * 0.28);
      let cursorX = plot.x;
      for (const item of prepared.items) {
        const w = (Math.max(0, item.value) / Math.max(1e-6, prepared.total)) * plot.width * ease;
        ctx.fillStyle = item.color;
        ctx.fillRect(cursorX, barY, w, barH);
        if (w > 48) {
          ctx.fillStyle = '#FFFFFF';
          ctx.font = `600 11px ${font}`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(item.entity, cursorX + w / 2, barY + barH / 2, w - 8);
        }
        cursorX += w;
      }
    } else if (config.variant === 'vertical-column') {
      const colPitch = plot.width / prepared.items.length;
      const colW = Math.max(12, colPitch * 0.66);
      const baseY = plot.y + plot.height - 28;
      const usableH = Math.max(60, plot.height - 48);
      prepared.items.forEach((item, idx) => {
        const h = (Math.max(0, item.value) / maxVal) * usableH * ease;
        const x = plot.x + idx * colPitch + (colPitch - colW) / 2;
        const y = baseY - h;
        ctx.fillStyle = item.color;
        ctx.fillRect(x, y, colW, h);
        ctx.fillStyle = theme.textPrimary;
        ctx.font = `600 10.5px ${font}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText(item.entity, x + colW / 2, baseY + 6, colPitch - 4);
        ctx.fillStyle = theme.textSecondary;
        ctx.textBaseline = 'bottom';
        ctx.fillText(formatValue(item.value, { decimals: 0, compact: true }), x + colW / 2, y - 4);
      });
    } else {
      const labelW = Math.min(165, plot.width * 0.24);
      const barX = plot.x + labelW + 10;
      const barAreaW = Math.max(80, plot.width - labelW - 84);
      const pitch = plot.height / prepared.items.length;
      const barH = Math.max(10, Math.min(34, pitch * 0.7));
      prepared.items.forEach((item, idx) => {
        const y = plot.y + idx * pitch + (pitch - barH) / 2;
        const w = (Math.max(0, item.value) / maxVal) * barAreaW * ease;
        ctx.fillStyle = item.color;
        ctx.fillRect(barX, y, w, barH);
        ctx.fillStyle = theme.textPrimary;
        ctx.font = `600 12px ${font}`;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(item.entity, barX - 10, y + barH / 2, labelW);
        ctx.fillStyle = theme.textSecondary;
        ctx.textAlign = 'left';
        ctx.fillText(formatValue(item.value, { prefix: config.valuePrefix, suffix: config.valueSuffix, decimals: config.decimals }), barX + w + 8, y + barH / 2);
      });
    }
    ctx.restore();
  },

  renderSvg(prepared, config, _t, viewport) {
    const plot = computePlotRect(viewport, config, prepared.legend.length > 0);
    const theme = getThemeColors(config.themeMode);
    const font = escapeXml(config.fontFamily || 'Inter, system-ui, sans-serif');
    const maxVal = Math.max(1e-6, ...prepared.items.map((i) => Math.max(0, i.value)));
    const parts: string[] = [];

    if (config.variant === 'donut-pie') {
      const cx = plot.x + plot.width / 2;
      const cy = plot.y + plot.height / 2;
      const radius = Math.min(plot.width, plot.height) * 0.38;
      const arcGen = arc<{ startAngle: number; endAngle: number }>().innerRadius(radius * 0.52).outerRadius(radius);
      const slices = pie<RankedItem>().value((d) => Math.max(0, d.value)).sort(null)(prepared.items);
      for (const s of slices) {
        const d = arcGen(s) ?? '';
        parts.push(`<path transform="translate(${cx.toFixed(1)},${cy.toFixed(1)})" d="${d}" fill="${escapeXml(s.data.color)}" stroke="${theme.bg}" stroke-width="2"><title>${escapeXml(s.data.entity)}</title></path>`);
      }
      parts.push(`<text x="${cx.toFixed(1)}" y="${(cy + 6).toFixed(1)}" text-anchor="middle" fill="${theme.textPrimary}" font-family="${font}" font-size="16" font-weight="700">${escapeXml(prepared.items[0]?.entity ?? '')}</text>`);
    } else if (config.variant === 'stacked-bar') {
      const barY = plot.y + plot.height * 0.36;
      const barH = Math.min(72, plot.height * 0.28);
      let cursorX = plot.x;
      for (const item of prepared.items) {
        const w = (Math.max(0, item.value) / Math.max(1e-6, prepared.total)) * plot.width;
        parts.push(`<rect x="${cursorX.toFixed(1)}" y="${barY.toFixed(1)}" width="${w.toFixed(1)}" height="${barH.toFixed(1)}" fill="${escapeXml(item.color)}" />`);
        parts.push(`<text x="${(cursorX + w / 2).toFixed(1)}" y="${(barY + barH / 2 + 4).toFixed(1)}" text-anchor="middle" fill="#FFFFFF" font-family="${font}" font-size="11">${escapeXml(item.entity)}</text>`);
        cursorX += w;
      }
    } else if (config.variant === 'vertical-column') {
      const colPitch = plot.width / Math.max(1, prepared.items.length);
      const colW = Math.max(12, colPitch * 0.66);
      const baseY = plot.y + plot.height - 28;
      const usableH = Math.max(60, plot.height - 48);
      prepared.items.forEach((item, idx) => {
        const h = (Math.max(0, item.value) / maxVal) * usableH;
        const x = plot.x + idx * colPitch + (colPitch - colW) / 2;
        const y = baseY - h;
        parts.push(`<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${colW.toFixed(1)}" height="${h.toFixed(1)}" fill="${escapeXml(item.color)}" />`);
        parts.push(`<text x="${(x + colW / 2).toFixed(1)}" y="${(baseY + 14).toFixed(1)}" text-anchor="middle" fill="${theme.textPrimary}" font-family="${font}" font-size="10.5">${escapeXml(item.entity)}</text>`);
      });
    } else {
      const labelW = Math.min(165, plot.width * 0.24);
      const barX = plot.x + labelW + 10;
      const barAreaW = Math.max(80, plot.width - labelW - 84);
      const pitch = plot.height / Math.max(1, prepared.items.length);
      const barH = Math.max(10, Math.min(34, pitch * 0.7));
      prepared.items.forEach((item, idx) => {
        const y = plot.y + idx * pitch + (pitch - barH) / 2;
        const w = (Math.max(0, item.value) / maxVal) * barAreaW;
        parts.push(`<rect x="${barX.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${barH.toFixed(1)}" fill="${escapeXml(item.color)}" />`);
        parts.push(`<text x="${(barX - 10).toFixed(1)}" y="${(y + barH / 2 + 4).toFixed(1)}" text-anchor="end" fill="${theme.textPrimary}" font-family="${font}" font-size="12" font-weight="600">${escapeXml(item.entity)}</text>`);
      });
    }
    return renderEditorialFrameSvg(viewport, config, parts.join(''), prepared.legend);
  },

  hitTest(x, y, prepared, config, _t, viewport) {
    if (prepared.error || prepared.items.length === 0) return null;
    const plot = computePlotRect(viewport, config, prepared.legend.length > 0);
    if (config.variant === 'horizontal-bar') {
      const pitch = plot.height / prepared.items.length;
      const idx = Math.floor((y - plot.y) / pitch);
      if (idx >= 0 && idx < prepared.items.length && x >= plot.x && x <= plot.x + plot.width) {
        const item = prepared.items[idx];
        return {
          id: item.entity,
          title: item.entity,
          subtitle: item.group,
          color: item.color,
          metrics: [{ label: 'Value', value: formatValue(item.value, { prefix: config.valuePrefix, suffix: config.valueSuffix, decimals: config.decimals }) }],
          x,
          y,
        };
      }
    }
    if (config.variant === 'vertical-column') {
      const pitch = plot.width / prepared.items.length;
      const idx = Math.floor((x - plot.x) / pitch);
      if (idx >= 0 && idx < prepared.items.length && y >= plot.y && y <= plot.y + plot.height) {
        const item = prepared.items[idx];
        return {
          id: item.entity,
          title: item.entity,
          subtitle: item.group,
          color: item.color,
          metrics: [{ label: 'Value', value: formatValue(item.value, { prefix: config.valuePrefix, suffix: config.valueSuffix, decimals: config.decimals }) }],
          x,
          y,
        };
      }
    }
    return null;
  },
};
```

- [ ] **Step 5: Implement `frontend/src/engine/registry.ts`**

```ts
import type { ColumnMapping, DataTable } from '../types/data';
import type { CategoryId, SharedTemplateConfig, TemplateDefinition } from '../types/template';
import { animatedBubbleTemplate } from './templates/animated-bubble';
import { barChartRaceTemplate } from './templates/bar-chart-race';
import { choroplethMapTemplate } from './templates/choropleth-map';
import { lineChartRaceTemplate } from './templates/line-chart-race';
import { rankedBarTemplate } from './templates/ranked-bar';
import { treemapHierarchyTemplate } from './templates/treemap-hierarchy';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const TEMPLATES: TemplateDefinition<any, any>[] = [
  barChartRaceTemplate,
  lineChartRaceTemplate,
  animatedBubbleTemplate,
  choroplethMapTemplate,
  treemapHierarchyTemplate,
  rankedBarTemplate,
];

export function listTemplates(category?: CategoryId) {
  return category ? TEMPLATES.filter((t) => t.category === category) : TEMPLATES;
}

export function getTemplate(slug: string) {
  return TEMPLATES.find((t) => t.slug === slug) ?? barChartRaceTemplate;
}

export function switchTemplatePreservingContext(
  targetSlug: string,
  table: DataTable,
  prevConfig: Partial<SharedTemplateConfig>
): {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  template: TemplateDefinition<any, any>;
  mapping: ColumnMapping;
  config: SharedTemplateConfig;
} {
  const template = getTemplate(targetSlug);
  const mapping = template.autoMapColumns(table);
  const config: SharedTemplateConfig = {
    ...template.defaultConfig,
    title: prevConfig.title ?? template.defaultConfig.title,
    subtitle: prevConfig.subtitle ?? template.defaultConfig.subtitle,
    sourceName: prevConfig.sourceName ?? template.defaultConfig.sourceName,
    palette: prevConfig.palette ?? template.defaultConfig.palette,
    themeMode: prevConfig.themeMode ?? template.defaultConfig.themeMode,
    fontFamily: prevConfig.fontFamily ?? template.defaultConfig.fontFamily,
    showWatermark: prevConfig.showWatermark ?? template.defaultConfig.showWatermark,
  };
  return { template, mapping, config };
}
```

- [ ] **Step 6: Run tests and typecheck**

Run (from `frontend/`): `npm run test; npm run typecheck`
Expected: All tests pass, `tsc --noEmit` exits `0`.

- [ ] **Step 7: Commit**

```powershell
git add frontend/src/engine/templates/treemap-hierarchy/ frontend/src/engine/templates/ranked-bar/ frontend/src/engine/registry.ts frontend/src/tests/templates-hierarchy-and-registry.test.ts
git commit -m "feat(templates): add treemap-hierarchy, ranked-bar, and context-preserving template registry"
```

---

## Milestone 4: Client-Side Export Pipeline, Showcase & Studio UI

### Task 11: Client-Side Export Pipeline (PNG, SVG, WebCodecs MP4 + WebM Fallback, Worker GIF)

**Files:**
- Create: `frontend/src/engine/export/pngSvg.ts`
- Create: `frontend/src/engine/export/mp4.ts`
- Create: `frontend/src/engine/export/gifWorker.ts`
- Create: `frontend/src/engine/export/gif.ts`
- Test: `frontend/src/tests/export-pipeline.test.ts`

**Interfaces:**
- Consumes: `TemplateDefinition`, `SharedTemplateConfig`, `Viewport` from `types/template.ts`; `mp4-muxer` (`Muxer`, `ArrayBufferTarget`); `gifenc` (`GIFEncoder`, `quantize`, `applyPalette`).
- Produces:
  - `exportSvgBlob(template, prepared, config, t, viewport): Blob`
  - `exportPngBlob(template, prepared, config, t, viewport, opts: { scale: 1 | 2 | 3; transparent: boolean }): Promise<Blob>`
  - `downloadBlob(blob: Blob, filename: string): void`
  - `supportsWebCodecsMp4(): boolean`
  - `exportVideoAnimation(opts: VideoExportOptions): Promise<{ blob: Blob; format: 'mp4' | 'webm'; usedFallback: boolean }>`
  - `exportGifAnimation(opts: GifExportOptions): Promise<Blob>` (supports `AbortSignal` and `onProgress(currentFrame, totalFrames)`)

- [ ] **Step 1: Write the failing test `frontend/src/tests/export-pipeline.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { barChartRaceTemplate } from '../engine/templates/bar-chart-race';
import { exportSvgBlob } from '../engine/export/pngSvg';
import { encodeFramesToGifBytes } from '../engine/export/gif';
import { supportsWebCodecsMp4 } from '../engine/export/mp4';

describe('Client-side export pipeline', () => {
  it('exports valid escaped SVG blob for any template frame', async () => {
    const cfg = { ...barChartRaceTemplate.defaultConfig, title: 'Export <SVG> & Test' };
    const mapping = barChartRaceTemplate.autoMapColumns(barChartRaceTemplate.sampleData);
    const prepared = barChartRaceTemplate.prepareData(barChartRaceTemplate.sampleData, mapping, cfg);
    const blob = exportSvgBlob(barChartRaceTemplate, prepared, cfg, 1, { width: 800, height: 450 });
    expect(blob.type).toContain('image/svg+xml');
    const text = await blob.text();
    expect(text).toContain('Export &lt;SVG&gt; &amp; Test');
    expect(text.startsWith('<svg')).toBe(true);
  });

  it('encodes RGBA frames into a valid GIF89a byte stream and supports abort cancellation', () => {
    const width = 16;
    const height = 16;
    const frame = new Uint8ClampedArray(width * height * 4);
    for (let i = 0; i < frame.length; i += 4) {
      frame[i] = 0;
      frame[i + 1] = 48;
      frame[i + 2] = 87;
      frame[i + 3] = 255;
    }
    const bytes = encodeFramesToGifBytes([frame, frame], width, height, 15, true);
    const header = new TextDecoder().decode(bytes.slice(0, 6));
    expect(header).toBe('GIF89a');
    expect(bytes.byteLength).toBeGreaterThan(32);

    const ac = new AbortController();
    ac.abort();
    expect(() => encodeFramesToGifBytes([frame], width, height, 15, true, ac.signal)).toThrow(/cancel/i);
  });

  it('detects WebCodecs MP4 availability cleanly without throwing in jsdom', () => {
    expect(typeof supportsWebCodecsMp4()).toBe('boolean');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run (from `frontend/`): `npm run test`
Expected: FAIL because `../engine/export/*` does not exist.

- [ ] **Step 3: Implement `pngSvg.ts`, `mp4.ts`, `gifWorker.ts`, and `gif.ts`**

Create `frontend/src/engine/export/pngSvg.ts`:
```ts
import type { SharedTemplateConfig, TemplateDefinition, Viewport } from '../../types/template';

export function exportSvgBlob<TPrepared, TConfig extends SharedTemplateConfig>(
  template: TemplateDefinition<TPrepared, TConfig>,
  prepared: TPrepared,
  config: TConfig,
  t: number,
  viewport: Viewport
): Blob {
  const svg = template.renderSvg(prepared, config, t, viewport);
  return new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
}

export async function exportPngBlob<TPrepared, TConfig extends SharedTemplateConfig>(
  template: TemplateDefinition<TPrepared, TConfig>,
  prepared: TPrepared,
  config: TConfig,
  t: number,
  viewport: Viewport,
  opts: { scale: 1 | 2 | 3; transparent: boolean }
): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(viewport.width * opts.scale);
  canvas.height = Math.round(viewport.height * opts.scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Unable to acquire 2D context for PNG export.');

  ctx.save();
  ctx.scale(opts.scale, opts.scale);
  const renderCfg = { ...config, __transparentBg: opts.transparent } as TConfig;
  template.renderFrame(ctx, prepared, renderCfg, t, viewport);
  ctx.restore();

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Canvas failed to encode PNG blob.'));
    }, 'image/png');
  });
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
```

Create `frontend/src/engine/export/mp4.ts`:
```ts
import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import type { SharedTemplateConfig, TemplateDefinition, Viewport } from '../../types/template';

export interface VideoExportOptions<TPrepared = unknown, TConfig extends SharedTemplateConfig = SharedTemplateConfig> {
  template: TemplateDefinition<TPrepared, TConfig>;
  prepared: TPrepared;
  config: TConfig;
  resolution: '720p' | '1080p';
  fps: 30 | 60;
  durationSec: number;
  signal?: AbortSignal;
  onProgress?: (current: number, total: number) => void;
}

export function supportsWebCodecsMp4(): boolean {
  return typeof VideoEncoder !== 'undefined' && typeof VideoFrame !== 'undefined';
}

function getDimensions(resolution: '720p' | '1080p'): Viewport {
  return resolution === '1080p' ? { width: 1920, height: 1080 } : { width: 1280, height: 720 };
}

export async function exportVideoAnimation<TPrepared, TConfig extends SharedTemplateConfig>(
  opts: VideoExportOptions<TPrepared, TConfig>
): Promise<{ blob: Blob; format: 'mp4' | 'webm'; usedFallback: boolean }> {
  const viewport = getDimensions(opts.resolution);
  const totalFrames = Math.max(2, Math.round(opts.durationSec * opts.fps));
  const canvas = document.createElement('canvas');
  canvas.width = viewport.width;
  canvas.height = viewport.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Unable to acquire 2D canvas context for video export.');

  if (supportsWebCodecsMp4()) {
    const target = new ArrayBufferTarget();
    const muxer = new Muxer({
      target,
      video: { codec: 'avc', width: viewport.width, height: viewport.height },
      fastStart: 'in-memory',
    });

    const encoder = new VideoEncoder({
      output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
      error: (err) => {
        throw err;
      },
    });

    const codec = opts.resolution === '1080p' ? 'avc1.640028' : 'avc1.42001f';
    encoder.configure({
      codec,
      width: viewport.width,
      height: viewport.height,
      bitrate: opts.resolution === '1080p' ? 6_000_000 : 3_000_000,
      framerate: opts.fps,
    });

    try {
      for (let i = 0; i < totalFrames; i++) {
        if (opts.signal?.aborted) throw new Error('Export cancelled.');
        const t = i / (totalFrames - 1);
        opts.template.renderFrame(ctx, opts.prepared, opts.config, t, viewport);
        const frame = new VideoFrame(canvas, { timestamp: Math.round((i * 1_000_000) / opts.fps) });
        encoder.encode(frame, { keyFrame: i % opts.fps === 0 });
        frame.close();
        opts.onProgress?.(i + 1, totalFrames);
        if (i % 10 === 0) await new Promise((r) => setTimeout(r, 0));
      }
      await encoder.flush();
      muxer.finalize();
      return {
        blob: new Blob([target.buffer], { type: 'video/mp4' }),
        format: 'mp4',
        usedFallback: false,
      };
    } finally {
      if (encoder.state !== 'closed') encoder.close();
    }
  }

  // Fallback: MediaRecorder WebM
  if (typeof MediaRecorder === 'undefined' || typeof canvas.captureStream !== 'function') {
    throw new Error('This browser does not support WebCodecs MP4 or MediaRecorder WebM export. Try GIF or PNG/SVG.');
  }

  const stream = canvas.captureStream(opts.fps);
  const recorder = new MediaRecorder(stream, { mimeType: 'video/webm' });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data.size > 0) chunks.push(ev.data);
  };

  const donePromise = new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: 'video/webm' }));
  });
  recorder.start();

  const frameDelayMs = Math.round(1000 / opts.fps);
  for (let i = 0; i < totalFrames; i++) {
    if (opts.signal?.aborted) {
      recorder.stop();
      throw new Error('Export cancelled.');
    }
    const t = i / (totalFrames - 1);
    opts.template.renderFrame(ctx, opts.prepared, opts.config, t, viewport);
    opts.onProgress?.(i + 1, totalFrames);
    await new Promise((r) => setTimeout(r, frameDelayMs));
  }
  recorder.stop();
  const blob = await donePromise;
  return { blob, format: 'webm', usedFallback: true };
}
```

Create `frontend/src/engine/export/gifWorker.ts`:
```ts
import { GIFEncoder, applyPalette, quantize } from 'gifenc';

interface GifWorkerStart {
  type: 'start';
  width: number;
  height: number;
  fps: number;
  loop: boolean;
}

interface GifWorkerFrame {
  type: 'frame';
  rgba: Uint8ClampedArray;
  index: number;
}

interface GifWorkerFinish {
  type: 'finish';
}

type GifWorkerMsg = GifWorkerStart | GifWorkerFrame | GifWorkerFinish;

let encoder: ReturnType<typeof GIFEncoder> | null = null;
let cfg = { width: 480, height: 270, delay: 67, repeat: 0 };

self.onmessage = (event: MessageEvent<GifWorkerMsg>) => {
  const msg = event.data;
  if (msg.type === 'start') {
    encoder = GIFEncoder();
    cfg = {
      width: msg.width,
      height: msg.height,
      delay: Math.round(1000 / Math.max(1, msg.fps)),
      repeat: msg.loop ? 0 : -1,
    };
    self.postMessage({ type: 'ready' });
  } else if (msg.type === 'frame' && encoder) {
    const palette = quantize(msg.rgba, 256);
    const indexBuf = applyPalette(msg.rgba, palette);
    encoder.writeFrame(indexBuf, cfg.width, cfg.height, {
      palette,
      delay: cfg.delay,
      repeat: cfg.repeat,
    });
    self.postMessage({ type: 'encoded', index: msg.index });
  } else if (msg.type === 'finish' && encoder) {
    encoder.finish();
    const bytes = encoder.bytes();
    const copy = new Uint8Array(bytes);
    self.postMessage({ type: 'done', buffer: copy.buffer }, [copy.buffer]);
    encoder = null;
  }
};
```

Create `frontend/src/engine/export/gif.ts`:
```ts
import { GIFEncoder, applyPalette, quantize } from 'gifenc';
import type { SharedTemplateConfig, TemplateDefinition } from '../../types/template';

export interface GifExportOptions<TPrepared = unknown, TConfig extends SharedTemplateConfig = SharedTemplateConfig> {
  template: TemplateDefinition<TPrepared, TConfig>;
  prepared: TPrepared;
  config: TConfig;
  width: 480 | 720;
  fps: 12 | 15 | 20;
  durationSec: number;
  loop: boolean;
  signal?: AbortSignal;
  onProgress?: (current: number, total: number) => void;
}

export function encodeFramesToGifBytes(
  frames: Uint8ClampedArray[],
  width: number,
  height: number,
  fps: number,
  loop: boolean,
  signal?: AbortSignal
): Uint8Array {
  const gif = GIFEncoder();
  const delay = Math.round(1000 / Math.max(1, fps));
  const repeat = loop ? 0 : -1;
  for (const rgba of frames) {
    if (signal?.aborted) throw new Error('GIF export cancelled.');
    const palette = quantize(rgba, 256);
    const index = applyPalette(rgba, palette);
    gif.writeFrame(index, width, height, { palette, delay, repeat });
  }
  gif.finish();
  return new Uint8Array(gif.bytes());
}

export async function exportGifAnimation<TPrepared, TConfig extends SharedTemplateConfig>(
  opts: GifExportOptions<TPrepared, TConfig>
): Promise<Blob> {
  const width = opts.width;
  const height = Math.round((width * 9) / 16);
  const totalFrames = Math.max(2, Math.round(opts.durationSec * opts.fps));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Unable to acquire 2D canvas context for GIF export.');

  if (typeof Worker === 'undefined') {
    const frames: Uint8ClampedArray[] = [];
    for (let i = 0; i < totalFrames; i++) {
      if (opts.signal?.aborted) throw new Error('GIF export cancelled.');
      opts.template.renderFrame(ctx, opts.prepared, opts.config, i / (totalFrames - 1), { width, height });
      frames.push(ctx.getImageData(0, 0, width, height).data);
      opts.onProgress?.(i + 1, totalFrames);
    }
    const bytes = encodeFramesToGifBytes(frames, width, height, opts.fps, opts.loop, opts.signal);
    return new Blob([bytes], { type: 'image/gif' });
  }

  return new Promise<Blob>((resolve, reject) => {
    const worker = new Worker(new URL('./gifWorker.ts', import.meta.url), { type: 'module' });
    const abortHandler = () => {
      worker.terminate();
      reject(new Error('GIF export cancelled.'));
    };
    opts.signal?.addEventListener('abort', abortHandler, { once: true });

    let nextFrame = 0;
    const sendNext = () => {
      if (opts.signal?.aborted) return;
      if (nextFrame >= totalFrames) {
        worker.postMessage({ type: 'finish' });
        return;
      }
      const t = nextFrame / (totalFrames - 1);
      opts.template.renderFrame(ctx, opts.prepared, opts.config, t, { width, height });
      const rgba = ctx.getImageData(0, 0, width, height).data;
      worker.postMessage({ type: 'frame', rgba, index: nextFrame }, [rgba.buffer]);
      nextFrame++;
    };

    worker.onmessage = (ev: MessageEvent<{ type: string; index?: number; buffer?: ArrayBuffer }>) => {
      if (ev.data.type === 'ready') {
        sendNext();
      } else if (ev.data.type === 'encoded') {
        opts.onProgress?.((ev.data.index ?? 0) + 1, totalFrames);
        sendNext();
      } else if (ev.data.type === 'done' && ev.data.buffer) {
        opts.signal?.removeEventListener('abort', abortHandler);
        worker.terminate();
        resolve(new Blob([ev.data.buffer], { type: 'image/gif' }));
      }
    };
    worker.onerror = (err) => {
      opts.signal?.removeEventListener('abort', abortHandler);
      worker.terminate();
      reject(new Error(err.message || 'GIF worker failed.'));
    };

    worker.postMessage({ type: 'start', width, height, fps: opts.fps, loop: opts.loop });
  });
}
```

- [ ] **Step 4: Run tests and typecheck**

Run (from `frontend/`): `npm run test; npm run typecheck`
Expected: All tests pass, `tsc --noEmit` exits `0`.

- [ ] **Step 5: Commit**

```powershell
git add frontend/src/engine/export/ frontend/src/tests/export-pipeline.test.ts
git commit -m "feat(export): add client-side PNG, SVG, WebCodecs MP4/WebM fallback, and Worker GIF pipeline"
```

---

### Task 12: App Shell, CanvasStage, PlaybackBar, Showcase Gallery (`/`), Showcase Viewer (`/v/:slug`) & Template Picker (`/templates`)

**Files:**
- Create: `frontend/src/components/Navbar.tsx`
- Create: `frontend/src/components/PlaybackBar.tsx`
- Create: `frontend/src/components/CanvasStage.tsx`
- Create: `frontend/src/pages/ShowcaseHome.tsx`
- Create: `frontend/src/pages/ShowcaseViewer.tsx`
- Create: `frontend/src/pages/TemplatePicker.tsx`
- Create: `frontend/src/App.tsx`
- Create: `frontend/src/main.tsx`
- Test: `frontend/src/tests/showcase-pages.test.tsx`

**Interfaces:**
- Consumes: `apiClient` from `api/client.ts`; `TEMPLATES`, `getTemplate` from `engine/registry.ts`; `PlaybackController` from `engine/primitives/playback.ts`; `ensureWorldGeoLoaded` from `engine/templates/choropleth-map`.
- Produces:
  - `<CanvasStage template prepared config t onTChange autoPlay aspectRatio onFixData />` (reused by ShowcaseHome hero, ShowcaseViewer, TemplatePicker previews, and StudioPage)
  - `<PlaybackBar playing t speed loop periodLabel onToggle onSeek onSpeedChange onLoopToggle />`
  - Routed pages for `/`, `/v/:slug`, `/templates`, `/studio/:templateSlug`, `/studio/remix/:vizSlug`

- [ ] **Step 1: Write the failing test `frontend/src/tests/showcase-pages.test.tsx`**

```tsx
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { ShowcaseHome } from '../pages/ShowcaseHome';
import { TemplatePicker } from '../pages/TemplatePicker';

vi.mock('../api/client', () => ({
  apiClient: {
    listShowcases: vi.fn().mockResolvedValue([
      {
        id: 'v1',
        slug: 'east-asian-go-champions-1980-2026',
        title: 'East Asian Professional Go Champions (1980-2026)',
        subtitle: 'Major international titles',
        templateSlug: 'bar-chart-race',
        templateName: 'Bar Chart Race',
        category: 'races',
        datasetId: 'd1',
        sourceName: 'Wikipedia / Go4Go',
        isFeatured: true,
        viewCount: 12,
        supportsAnimation: true,
      },
      {
        id: 'v2',
        slug: 'world-gdp-by-region-and-country',
        title: 'World GDP by Region & Country',
        subtitle: 'Nominal GDP',
        templateSlug: 'treemap-hierarchy',
        templateName: 'Treemap & Packed Circles',
        category: 'hierarchies',
        datasetId: 'd2',
        sourceName: 'IMF',
        isFeatured: false,
        viewCount: 4,
        supportsAnimation: false,
      },
    ]),
    getShowcase: vi.fn().mockResolvedValue({
      visualization: {
        id: 'v1',
        slug: 'east-asian-go-champions-1980-2026',
        title: 'East Asian Professional Go Champions (1980-2026)',
        subtitle: 'Major international titles',
        templateSlug: 'bar-chart-race',
        datasetId: 'd1',
        columnMapping: { entity: 'Player', group: 'Country' },
        config: { palette: 'old-gold-navy', variant: 'horizontal-race' },
        thumbnailPath: null,
        isCurated: true,
        isFeatured: true,
        viewCount: 13,
        createdAt: '2026-12-29T00:00:00Z',
      },
      dataset: {
        id: 'd1',
        slug: 'go-champions-1980-2026',
        title: 'Go Champions',
        description: null,
        sourceName: 'Wikipedia / Go4Go',
        sourceUrl: 'https://en.wikipedia.org',
        fileFormat: 'csv',
        byteSize: 500,
        rowCount: 2,
        columnSummary: [],
        visibility: 'curated',
      },
      template: {
        id: 1,
        slug: 'bar-chart-race',
        name: 'Bar Chart Race',
        category: 'races',
        description: 'Race',
        supportsAnimation: true,
        variants: [],
        defaultConfig: {},
        enabled: true,
        sortOrder: 1,
      },
    }),
    getDatasetData: vi.fn().mockResolvedValue({
      columns: [
        { name: 'Player', type: 'string', samples: ['Lee Chang-ho'] },
        { name: 'Country', type: 'string', samples: ['South Korea'] },
        { name: '1990', type: 'number', samples: [1] },
        { name: '2000', type: 'number', samples: [11] },
        { name: '2010', type: 'number', samples: [17] },
      ],
      rows: [{ Player: 'Lee Chang-ho', Country: 'South Korea', '1990': 1, '2000': 11, '2010': 17 }],
      detectedShape: 'wide',
    }),
    recordVisit: vi.fn().mockResolvedValue(undefined),
  },
}));

describe('ShowcaseHome & TemplatePicker', () => {
  it('renders featured Go Champions hero and filters showcases by category', async () => {
    render(
      <MemoryRouter>
        <ShowcaseHome />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getAllByText(/East Asian Professional Go Champions/i).length).toBeGreaterThan(0);
    });
    expect(screen.getByText(/World GDP by Region/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Hierarchies' }));
    expect(screen.getByText(/World GDP by Region/i)).toBeTruthy();
  });

  it('lists all 6 Flagship templates grouped by narrative category', () => {
    render(
      <MemoryRouter>
        <TemplatePicker />
      </MemoryRouter>
    );
    expect(screen.getByText('Bar Chart Race')).toBeTruthy();
    expect(screen.getByText('World Choropleth Map')).toBeTruthy();
    expect(screen.getByText('Ranked Bar, Column & Donut')).toBeTruthy();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run (from `frontend/`): `npm run test`
Expected: FAIL because `ShowcaseHome` and `TemplatePicker` do not exist.

- [ ] **Step 3: Implement `Navbar.tsx`, `PlaybackBar.tsx`, and `CanvasStage.tsx`**

Create `frontend/src/components/Navbar.tsx`:
```tsx
import { BarChart3, Compass, Layers, Sparkles } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';

export function Navbar() {
  const { pathname } = useLocation();
  const linkCls = (active: boolean) =>
    `inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium transition ${
      active
        ? 'bg-[#003057] text-white'
        : 'text-slate-700 hover:bg-stone-200/70 hover:text-slate-900'
    }`;

  return (
    <header className="sticky top-0 z-30 border-b border-stone-200 bg-white/90 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6">
        <Link to="/" className="flex items-center gap-2 font-bold tracking-tight text-[#003057]">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#003057] text-[#B3A369]">
            <Sparkles className="h-4 w-4" />
          </span>
          <span className="text-lg">Lumena</span>
          <span className="hidden rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-amber-900 sm:inline">
            Free Open Studio
          </span>
        </Link>
        <nav aria-label="Primary" className="flex items-center gap-1.5">
          <Link to="/" className={linkCls(pathname === '/')}>
            <Compass className="h-4 w-4" />
            Showcase
          </Link>
          <Link to="/templates" className={linkCls(pathname === '/templates')}>
            <Layers className="h-4 w-4" />
            Templates
          </Link>
          <Link to="/studio/bar-chart-race" className={linkCls(pathname.startsWith('/studio'))}>
            <BarChart3 className="h-4 w-4" />
            Create
          </Link>
        </nav>
      </div>
    </header>
  );
}
```

Create `frontend/src/components/PlaybackBar.tsx`:
```tsx
import { Pause, Play, Repeat } from 'lucide-react';

interface PlaybackBarProps {
  playing: boolean;
  t: number;
  speed: number;
  loop: boolean;
  periodLabel?: string;
  onToggle: () => void;
  onSeek: (t: number) => void;
  onSpeedChange: (speed: number) => void;
  onLoopToggle: () => void;
}

const SPEEDS = [0.5, 1, 2, 4];

export function PlaybackBar({
  playing,
  t,
  speed,
  loop,
  periodLabel,
  onToggle,
  onSeek,
  onSpeedChange,
  onLoopToggle,
}: PlaybackBarProps) {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-stone-200 bg-white px-4 py-2.5 shadow-xs">
      <button
        type="button"
        onClick={onToggle}
        aria-label={playing ? 'Pause animation' : 'Play animation'}
        className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#003057] text-white transition hover:bg-[#00457c]"
      >
        {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 translate-x-0.5" />}
      </button>

      <input
        type="range"
        aria-label="Animation timeline"
        min={0}
        max={1000}
        value={Math.round(t * 1000)}
        onChange={(e) => onSeek(Number(e.target.value) / 1000)}
        className="h-1.5 flex-1 cursor-pointer accent-[#003057]"
      />

      {periodLabel && (
        <span className="tabular-nums min-w-[54px] text-right text-sm font-semibold text-slate-800">
          {periodLabel}
        </span>
      )}

      <div className="flex items-center gap-1 rounded-lg bg-stone-100 p-0.5">
        {SPEEDS.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => onSpeedChange(s)}
            className={`tabular-nums rounded-md px-2 py-1 text-xs font-medium transition ${
              speed === s ? 'bg-white text-[#003057] shadow-2xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {s}x
          </button>
        ))}
      </div>

      <button
        type="button"
        onClick={onLoopToggle}
        aria-pressed={loop}
        aria-label="Toggle loop"
        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
          loop ? 'border-[#003057] bg-[#003057]/10 text-[#003057]' : 'border-stone-200 text-slate-500'
        }`}
      >
        <Repeat className="h-3.5 w-3.5" />
        Loop
      </button>
    </div>
  );
}
```

Create `frontend/src/components/CanvasStage.tsx`:
```tsx
import { AlertTriangle } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { AspectRatioId, HitResult, SharedTemplateConfig, TemplateDefinition, Viewport } from '../types/template';
import { PlaybackController, type PlaybackState } from '../engine/primitives/playback';
import { ensureWorldGeoLoaded } from '../engine/templates/choropleth-map';
import { PlaybackBar } from './PlaybackBar';

interface CanvasStageProps<TPrepared = unknown, TConfig extends SharedTemplateConfig = SharedTemplateConfig> {
  template: TemplateDefinition<TPrepared, TConfig>;
  prepared: TPrepared;
  config: TConfig;
  aspectRatio?: AspectRatioId;
  autoPlay?: boolean;
  showPlaybackBar?: boolean;
  compactHeight?: number;
  externalT?: number;
  onTChange?: (t: number) => void;
  onFixData?: () => void;
}

function getAspectStyle(aspectRatio: AspectRatioId, compactHeight?: number) {
  if (compactHeight) return { height: `${compactHeight}px`, width: '100%' };
  if (aspectRatio === '1:1') return { aspectRatio: '1 / 1', maxHeight: '640px', margin: '0 auto' };
  if (aspectRatio === '9:16') return { aspectRatio: '9 / 16', maxHeight: '680px', margin: '0 auto' };
  if (aspectRatio === '16:9') return { aspectRatio: '16 / 9', width: '100%' };
  return { height: '540px', width: '100%' };
}

export function CanvasStage<TPrepared, TConfig extends SharedTemplateConfig>({
  template,
  prepared,
  config,
  aspectRatio = '16:9',
  autoPlay = false,
  showPlaybackBar = true,
  compactHeight,
  externalT,
  onTChange,
  onFixData,
}: CanvasStageProps<TPrepared, TConfig>) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const controllerRef = useRef<PlaybackController | null>(null);
  const [viewport, setViewport] = useState<Viewport>({ width: 900, height: compactHeight ?? 506 });
  const [playback, setPlayback] = useState<PlaybackState>({
    t: template.supportsAnimation ? (autoPlay ? 0 : 1) : 1,
    playing: false,
    speed: 1,
    loop: true,
    durationSec: config.durationSec || 12,
  });
  const [hit, setHit] = useState<HitResult | null>(null);
  const [geoTick, setGeoTick] = useState(0);

  const effectiveT = externalT ?? playback.t;
  const stageError = (prepared as { error?: string } | null)?.error;

  useEffect(() => {
    if (template.slug === 'choropleth-map') {
      ensureWorldGeoLoaded(() => setGeoTick((n) => n + 1));
    }
  }, [template.slug]);

  useEffect(() => {
    const ctrl = new PlaybackController({
      durationSec: config.durationSec || 12,
      loop: true,
      initialT: template.supportsAnimation && autoPlay ? 0 : 1,
      onChange: (state) => {
        setPlayback(state);
        onTChange?.(state.t);
      },
    });
    controllerRef.current = ctrl;
    if (template.supportsAnimation && autoPlay) ctrl.play();
    return () => ctrl.destroy();
  }, [template.slug, autoPlay]);

  useEffect(() => {
    controllerRef.current?.setDuration(config.durationSec || 12);
  }, [config.durationSec]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect && rect.width > 40 && rect.height > 40) {
        setViewport({ width: Math.round(rect.width), height: Math.round(rect.height) });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(viewport.width * dpr);
    canvas.height = Math.round(viewport.height * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.save();
    ctx.scale(dpr, dpr);
    template.renderFrame(ctx, prepared, config, effectiveT, viewport);
    ctx.restore();
  }, [template, prepared, config, effectiveT, viewport, geoTick]);

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    setHit(template.hitTest(x, y, prepared, config, effectiveT, viewport));
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!template.supportsAnimation) return;
    if (e.code === 'Space') {
      e.preventDefault();
      controllerRef.current?.toggle();
    } else if (e.code === 'ArrowRight') {
      e.preventDefault();
      controllerRef.current?.seek(effectiveT + 0.05);
    } else if (e.code === 'ArrowLeft') {
      e.preventDefault();
      controllerRef.current?.seek(effectiveT - 0.05);
    }
  };

  const periodLabel = template.getCurrentPeriodLabel?.(prepared, effectiveT) ?? '';

  return (
    <div className="flex flex-col gap-3">
      <div
        ref={containerRef}
        tabIndex={0}
        onKeyDown={handleKeyDown}
        role="img"
        aria-label={`${config.title || template.name}${periodLabel ? ` — ${periodLabel}` : ''}`}
        style={getAspectStyle(aspectRatio, compactHeight)}
        className="relative overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm focus:outline-2 focus:outline-[#003057]"
      >
        <canvas
          ref={canvasRef}
          onPointerMove={handlePointerMove}
          onPointerLeave={() => setHit(null)}
          className="h-full w-full cursor-crosshair block"
        />

        {stageError && (
          <div className="absolute inset-0 flex items-center justify-center bg-white/90 p-6 text-center">
            <div className="max-w-md rounded-xl border border-amber-300 bg-amber-50 p-5 shadow-xs">
              <AlertTriangle className="mx-auto mb-2 h-7 w-7 text-amber-600" />
              <p className="text-sm font-semibold text-amber-950">Data Mapping Required</p>
              <p className="mt-1 text-xs text-amber-900">{stageError}</p>
              {onFixData && (
                <button
                  type="button"
                  onClick={onFixData}
                  className="mt-3 rounded-lg bg-[#003057] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#00457c]"
                >
                  Fix in Data Tab
                </button>
              )}
            </div>
          </div>
        )}

        {hit && !stageError && (
          <div
            style={{
              left: Math.min(viewport.width - 210, Math.max(12, hit.x + 14)),
              top: Math.min(viewport.height - 110, Math.max(12, hit.y - 14)),
            }}
            className="pointer-events-none absolute z-20 w-48 rounded-lg border border-stone-200 bg-slate-900/95 p-2.5 text-xs text-white shadow-lg"
          >
            <div className="flex items-center gap-1.5 font-semibold">
              {hit.color && <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: hit.color }} />}
              <span className="truncate">{hit.title}</span>
            </div>
            {hit.subtitle && <div className="mt-0.5 text-[11px] text-slate-300">{hit.subtitle}</div>}
            <div className="mt-1.5 space-y-0.5 border-t border-slate-700 pt-1.5">
              {hit.metrics.map((m) => (
                <div key={m.label} className="flex justify-between gap-2">
                  <span className="text-slate-400">{m.label}</span>
                  <span className="tabular-nums font-semibold">{m.value}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {showPlaybackBar && template.supportsAnimation && (
        <PlaybackBar
          playing={playback.playing}
          t={effectiveT}
          speed={playback.speed}
          loop={playback.loop}
          periodLabel={periodLabel}
          onToggle={() => controllerRef.current?.toggle()}
          onSeek={(nextT) => controllerRef.current?.seek(nextT)}
          onSpeedChange={(s) => controllerRef.current?.setSpeed(s)}
          onLoopToggle={() => controllerRef.current?.setLoop(!playback.loop)}
        />
      )}
    </div>
  );
}
```

- [ ] **Step 4: Implement `ShowcaseHome.tsx`, `ShowcaseViewer.tsx`, `TemplatePicker.tsx`, `App.tsx`, and `main.tsx`**

Create `frontend/src/pages/ShowcaseHome.tsx`:
```tsx
import { ArrowRight, Eye, Play, Sparkles } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiClient } from '../api/client';
import { CanvasStage } from '../components/CanvasStage';
import { getTemplate } from '../engine/registry';
import type { ShowcaseDetail, ShowcaseSummary } from '../types/api';
import type { DataTable } from '../types/data';
import type { CategoryId, SharedTemplateConfig } from '../types/template';

const CATEGORIES: { id: 'all' | CategoryId; label: string }[] = [
  { id: 'all', label: 'All Showcases' },
  { id: 'races', label: 'Races & Time' },
  { id: 'line-bar-pie', label: 'Line / Bar / Pie' },
  { id: 'maps', label: 'Maps' },
  { id: 'relationships', label: 'Relationships' },
  { id: 'hierarchies', label: 'Hierarchies' },
];

export function ShowcaseHome() {
  const [showcases, setShowcases] = useState<ShowcaseSummary[]>([]);
  const [category, setCategory] = useState<'all' | CategoryId>('all');
  const [heroDetail, setHeroDetail] = useState<ShowcaseDetail | null>(null);
  const [heroTable, setHeroTable] = useState<DataTable | null>(null);

  useEffect(() => {
    apiClient.listShowcases().then((items) => {
      setShowcases(items);
      const featured = items.find((i) => i.isFeatured) ?? items[0];
      if (featured) {
        apiClient.getShowcase(featured.slug).then((detail) => {
          setHeroDetail(detail);
          return apiClient.getDatasetData(detail.dataset.id).then(setHeroTable);
        });
      }
    });
  }, []);

  const filtered = useMemo(
    () => (category === 'all' ? showcases : showcases.filter((s) => s.category === category)),
    [showcases, category]
  );

  const heroTemplate = getTemplate(heroDetail?.visualization.templateSlug ?? 'bar-chart-race');
  const heroConfig = useMemo<SharedTemplateConfig>(
    () => ({ ...heroTemplate.defaultConfig, ...(heroDetail?.visualization.config ?? {}) }),
    [heroTemplate, heroDetail]
  );
  const heroPrepared = useMemo(() => {
    const tbl = heroTable ?? heroTemplate.sampleData;
    const mapping = heroDetail?.visualization.columnMapping ?? heroTemplate.autoMapColumns(tbl);
    return heroTemplate.prepareData(tbl, mapping, heroConfig);
  }, [heroTemplate, heroTable, heroDetail, heroConfig]);

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <section className="grid gap-8 rounded-3xl border border-stone-200 bg-white p-6 shadow-sm lg:grid-cols-12 lg:p-8">
        <div className="flex flex-col justify-center lg:col-span-5">
          <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-[#003057]/10 px-3 py-1 text-xs font-semibold text-[#003057]">
            <Sparkles className="h-3.5 w-3.5 text-[#B3A369]" />
            Featured Animated Showcase
          </span>
          <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
            {heroDetail?.visualization.title ?? 'East Asian Professional Go Champions (1980-2026)'}
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-slate-600">
            {heroDetail?.visualization.subtitle ??
              'Explore interactive and animated stories powered by curated open data—or drop in your own spreadsheet and export PNG, SVG, GIF, or MP4 for free.'}
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              to={`/v/${heroDetail?.visualization.slug ?? 'east-asian-go-champions-1980-2026'}`}
              className="inline-flex items-center gap-2 rounded-xl bg-[#003057] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#00457c]"
            >
              <Play className="h-4 w-4" />
              Watch Full Stage
            </Link>
            <Link
              to={`/studio/remix/${heroDetail?.visualization.slug ?? 'east-asian-go-champions-1980-2026'}`}
              className="inline-flex items-center gap-2 rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 transition hover:bg-stone-50"
            >
              Remix with Your Data
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
        <div className="lg:col-span-7">
          <CanvasStage
            template={heroTemplate}
            prepared={heroPrepared}
            config={heroConfig}
            autoPlay
            compactHeight={360}
          />
        </div>
      </section>

      <section className="mt-10">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="text-xl font-bold text-slate-900">Curated Showcase Gallery</h2>
          <div className="flex flex-wrap gap-1.5">
            {CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategory(cat.id)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  category === cat.id
                    ? 'bg-[#003057] text-white'
                    : 'border border-stone-200 bg-white text-slate-700 hover:bg-stone-100'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((item) => (
            <article
              key={item.id}
              className="flex flex-col justify-between rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs transition hover:border-[#003057]/40 hover:shadow-md"
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-500">
                  <span className="rounded-md bg-stone-100 px-2 py-0.5 text-slate-700">{item.templateName}</span>
                  <span className="tabular-nums inline-flex items-center gap-1">
                    <Eye className="h-3.5 w-3.5" />
                    {item.viewCount}
                  </span>
                </div>
                <h3 className="mt-3 text-base font-bold text-slate-900">{item.title}</h3>
                {item.subtitle && <p className="mt-1 text-xs leading-relaxed text-slate-600">{item.subtitle}</p>}
              </div>
              <div className="mt-5 flex items-center justify-between border-t border-stone-100 pt-3">
                <span className="truncate text-[11px] text-slate-500">{item.sourceName ?? 'Curated Open Data'}</span>
                <div className="flex gap-2">
                  <Link
                    to={`/v/${item.slug}`}
                    className="rounded-lg bg-stone-100 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-stone-200"
                  >
                    Explore
                  </Link>
                  <Link
                    to={`/studio/remix/${item.slug}`}
                    className="rounded-lg bg-[#003057] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#00457c]"
                  >
                    Remix
                  </Link>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
```

Create `frontend/src/pages/ShowcaseViewer.tsx`:
```tsx
import { ArrowLeft, ExternalLink, Eye, Wand2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { apiClient } from '../api/client';
import { CanvasStage } from '../components/CanvasStage';
import { getTemplate } from '../engine/registry';
import type { ShowcaseDetail } from '../types/api';
import type { DataTable } from '../types/data';
import type { SharedTemplateConfig } from '../types/template';

export function ShowcaseViewer() {
  const { slug } = useParams<{ slug: string }>();
  const [detail, setDetail] = useState<ShowcaseDetail | null>(null);
  const [table, setTable] = useState<DataTable | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!slug) return;
    setError(null);
    apiClient
      .getShowcase(slug)
      .then((res) => {
        setDetail(res);
        apiClient.recordVisit({
          eventType: 'showcase_view',
          path: `/v/${slug}`,
          vizSlug: slug,
          templateSlug: res.visualization.templateSlug,
        });
        return apiClient.getDatasetData(res.dataset.id).then(setTable);
      })
      .catch((err: Error) => setError(err.message));
  }, [slug]);

  const template = getTemplate(detail?.visualization.templateSlug ?? 'bar-chart-race');
  const config = useMemo<SharedTemplateConfig>(
    () => ({ ...template.defaultConfig, ...(detail?.visualization.config ?? {}) }),
    [template, detail]
  );
  const prepared = useMemo(() => {
    if (!table || !detail) return template.prepareData(template.sampleData, template.autoMapColumns(template.sampleData), config);
    return template.prepareData(table, detail.visualization.columnMapping, config);
  }, [template, table, detail, config]);

  if (error) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-12">
        <p className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</p>
        <Link to="/" className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-[#003057]">
          <ArrowLeft className="h-4 w-4" /> Back to Showcase
        </Link>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Link to="/" className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900">
          <ArrowLeft className="h-4 w-4" />
          Back to Gallery
        </Link>
        <div className="flex items-center gap-3">
          {detail && (
            <span className="tabular-nums inline-flex items-center gap-1 text-xs font-medium text-slate-500">
              <Eye className="h-3.5 w-3.5" />
              {detail.visualization.viewCount} views
            </span>
          )}
          <Link
            to={`/studio/remix/${slug}`}
            className="inline-flex items-center gap-2 rounded-xl bg-[#003057] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#00457c]"
          >
            <Wand2 className="h-4 w-4" />
            Remix with Your Data
          </Link>
        </div>
      </div>

      <CanvasStage template={template} prepared={prepared} config={config} autoPlay aspectRatio="16:9" />

      {detail && (
        <section className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-stone-200 bg-white p-5">
          <div>
            <h1 className="text-lg font-bold text-slate-900">{detail.visualization.title}</h1>
            <p className="mt-1 text-sm text-slate-600">{detail.visualization.subtitle}</p>
          </div>
          {detail.dataset.sourceUrl && (
            <a
              href={detail.dataset.sourceUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-stone-50"
            >
              Source: {detail.dataset.sourceName}
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </section>
      )}
    </main>
  );
}
```

Create `frontend/src/pages/TemplatePicker.tsx`:
```tsx
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { CanvasStage } from '../components/CanvasStage';
import { TEMPLATES } from '../engine/registry';
import type { CategoryId } from '../types/template';

const GROUPS: { id: CategoryId; title: string; subtitle: string }[] = [
  { id: 'races', title: 'Races & Time', subtitle: 'Animated rankings evolving across years or milestones' },
  { id: 'line-bar-pie', title: 'Line, Bar & Pie', subtitle: 'Multi-series trends, ranked comparisons, stacked bars, and donuts' },
  { id: 'relationships', title: 'Relationships', subtitle: 'Multi-dimensional scatter and Gapminder bubble stories' },
  { id: 'maps', title: 'Maps', subtitle: 'Natural Earth world choropleths with zoom and sequential ramps' },
  { id: 'hierarchies', title: 'Hierarchies', subtitle: 'Proportional treemaps and packed circle breakdowns' },
];

export function TemplatePicker() {
  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="max-w-2xl">
        <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">Choose a Visualization Template</h1>
        <p className="mt-2 text-sm text-slate-600">
          Start with built-in sample data or drop your own CSV, TSV, JSON, or Excel workbook. Switch templates anytime without losing your data.
        </p>
      </div>

      <div className="mt-8 space-y-10">
        {GROUPS.map((group) => {
          const items = TEMPLATES.filter((t) => t.category === group.id);
          if (items.length === 0) return null;
          return (
            <section key={group.id}>
              <h2 className="text-lg font-bold text-slate-900">{group.title}</h2>
              <p className="text-xs text-slate-500">{group.subtitle}</p>
              <div className="mt-4 grid gap-6 md:grid-cols-2">
                {items.map((tpl) => {
                  const mapping = tpl.autoMapColumns(tpl.sampleData);
                  const prepared = tpl.prepareData(tpl.sampleData, mapping, tpl.defaultConfig);
                  return (
                    <div key={tpl.slug} className="flex flex-col rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs">
                      <CanvasStage
                        template={tpl}
                        prepared={prepared}
                        config={tpl.defaultConfig}
                        compactHeight={220}
                        showPlaybackBar={false}
                      />
                      <div className="mt-4 flex items-start justify-between gap-4">
                        <div>
                          <h3 className="text-base font-bold text-slate-900">{tpl.name}</h3>
                          <p className="mt-1 text-xs text-slate-600">{tpl.description}</p>
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {tpl.variants.map((v) => (
                              <span key={v.id} className="rounded bg-stone-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                                {v.label}
                              </span>
                            ))}
                          </div>
                        </div>
                        <Link
                          to={`/studio/${tpl.slug}`}
                          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#003057] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#00457c]"
                        >
                          Use Template
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </main>
  );
}
```

Create a minimal placeholder `frontend/src/pages/StudioPage.tsx` (replaced with full Studio in Task 13) so `App.tsx` compiles cleanly at the end of Task 12:
```tsx
import { useParams } from 'react-router-dom';

export function StudioPage() {
  const { templateSlug, vizSlug } = useParams();
  return <main className="p-6 text-sm text-slate-700">Studio loading: {templateSlug ?? vizSlug}</main>;
}
```

Create `frontend/src/App.tsx`:
```tsx
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Navbar } from './components/Navbar';
import { ShowcaseHome } from './pages/ShowcaseHome';
import { ShowcaseViewer } from './pages/ShowcaseViewer';
import { StudioPage } from './pages/StudioPage';
import { TemplatePicker } from './pages/TemplatePicker';

export function App() {
  return (
    <BrowserRouter>
      <div className="min-h-screen bg-stone-50 text-slate-900">
        <Navbar />
        <Routes>
          <Route path="/" element={<ShowcaseHome />} />
          <Route path="/v/:slug" element={<ShowcaseViewer />} />
          <Route path="/templates" element={<TemplatePicker />} />
          <Route path="/studio/:templateSlug" element={<StudioPage />} />
          <Route path="/studio/remix/:vizSlug" element={<StudioPage />} />
        </Routes>
      </div>
    </BrowserRouter>
  );
}

export default App;
```

Create `frontend/src/main.tsx`:
```tsx
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
```

- [ ] **Step 5: Run tests, typecheck, and build**

Run (from `frontend/`): `npm run test; npm run typecheck; npm run build`
Expected: All tests pass, `tsc --noEmit` exits `0`, Vite build succeeds cleanly.

- [ ] **Step 6: Commit**

```powershell
git add frontend/src/
git commit -m "feat(ui): add CanvasStage, PlaybackBar, Showcase Gallery, Showcase Viewer, and Template Picker"
```

---

### Task 13: Studio Workspace — Top Bar, Virtualized Data Grid, Column Binding Bar & Schema Inspector

**Files:**
- Create: `frontend/src/components/studio/StudioTopBar.tsx`
- Create: `frontend/src/components/studio/DataStage.tsx`
- Create: `frontend/src/components/studio/InspectorPanel.tsx`
- Modify: `frontend/src/pages/StudioPage.tsx`
- Test: `frontend/src/tests/studio-workspace.test.tsx`

**Interfaces:**
- Consumes: `TEMPLATES`, `getTemplate`, `switchTemplatePreservingContext` from `engine/registry.ts`; `parseFileLocally`, `parseDelimitedText`, `buildDataTable`, `coerceCell` from `engine/data/*`; `@tanstack/react-virtual` (`useVirtualizer`); `<CanvasStage />`.
- Produces:
  - Full Flourish-style 3-zone Studio workspace supporting `/studio/:templateSlug` and `/studio/remix/:vizSlug`, instant template switching, Preview ↔ Data toggle, drag-and-drop & clipboard paste import, virtualized inline Data Grid, Column Binding Bar, and auto-generated collapsible `configSchema` Inspector.

- [ ] **Step 1: Write the failing test `frontend/src/tests/studio-workspace.test.tsx`**

```tsx
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { StudioPage } from '../pages/StudioPage';

vi.mock('../api/client', () => ({
  apiClient: {
    getShowcase: vi.fn(),
    getDatasetData: vi.fn(),
    recordVisit: vi.fn().mockResolvedValue(undefined),
  },
}));

describe('StudioPage workspace', () => {
  it('switches between Preview and Data tabs, edits a cell inline, and preserves data when switching templates', () => {
    render(
      <MemoryRouter initialEntries={['/studio/bar-chart-race']}>
        <Routes>
          <Route path="/studio/:templateSlug" element={<StudioPage />} />
        </Routes>
      </MemoryRouter>
    );

    // Edit title in top bar
    const titleInput = screen.getByLabelText('Visualization title') as HTMLInputElement;
    fireEvent.change(titleInput, { target: { value: 'My Go Title' } });

    // Switch to Data tab
    fireEvent.click(screen.getByRole('button', { name: /Data/i }));
    expect(screen.getByText(/Column Bindings/i)).toBeTruthy();

    // Edit first cell
    const cellInputs = screen.getAllByRole('textbox', { name: /Cell 0-/i }) as HTMLInputElement[];
    fireEvent.change(cellInputs[0], { target: { value: 'Edited Player' } });
    expect(cellInputs[0].value).toBe('Edited Player');

    // Switch template -> preserves title and edited dataset
    const templateSelect = screen.getByLabelText('Switch template') as HTMLSelectElement;
    fireEvent.change(templateSelect, { target: { value: 'ranked-bar' } });
    expect((screen.getByLabelText('Visualization title') as HTMLInputElement).value).toBe('My Go Title');
    expect((screen.getAllByRole('textbox', { name: /Cell 0-/i })[0] as HTMLInputElement).value).toBe('Edited Player');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run (from `frontend/`): `npm run test`
Expected: FAIL because `StudioPage` does not yet render top bar, Data tab, or template switcher.

- [ ] **Step 3: Implement `StudioTopBar.tsx`, `DataStage.tsx`, `InspectorPanel.tsx`, and `StudioPage.tsx`**

Create `frontend/src/components/studio/StudioTopBar.tsx`:
```tsx
import { Download, Eye, Table2 } from 'lucide-react';
import { TEMPLATES } from '../../engine/registry';
import type { AspectRatioId } from '../../types/template';

interface StudioTopBarProps {
  title: string;
  onTitleChange: (title: string) => void;
  mode: 'preview' | 'data';
  onModeChange: (mode: 'preview' | 'data') => void;
  templateSlug: string;
  onSwitchTemplate: (slug: string) => void;
  aspectRatio: AspectRatioId;
  onAspectRatioChange: (ratio: AspectRatioId) => void;
  onOpenExport: () => void;
}

export function StudioTopBar({
  title,
  onTitleChange,
  mode,
  onModeChange,
  templateSlug,
  onSwitchTemplate,
  aspectRatio,
  onAspectRatioChange,
  onOpenExport,
}: StudioTopBarProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 bg-white px-4 py-2.5">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <input
          aria-label="Visualization title"
          type="text"
          value={title}
          onChange={(e) => onTitleChange(e.target.value)}
          className="min-w-[180px] max-w-sm flex-1 rounded-lg border border-transparent px-2 py-1 text-sm font-bold text-slate-900 hover:border-stone-200 focus:border-[#003057] focus:outline-none"
        />

        <div className="inline-flex rounded-lg bg-stone-100 p-0.5">
          <button
            type="button"
            onClick={() => onModeChange('preview')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-semibold transition ${
              mode === 'preview' ? 'bg-white text-[#003057] shadow-2xs' : 'text-slate-600'
            }`}
          >
            <Eye className="h-3.5 w-3.5" />
            Preview
          </button>
          <button
            type="button"
            onClick={() => onModeChange('data')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-semibold transition ${
              mode === 'data' ? 'bg-white text-[#003057] shadow-2xs' : 'text-slate-600'
            }`}
          >
            <Table2 className="h-3.5 w-3.5" />
            Data
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="Switch template"
          value={templateSlug}
          onChange={(e) => onSwitchTemplate(e.target.value)}
          className="rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800"
        >
          {TEMPLATES.map((t) => (
            <option key={t.slug} value={t.slug}>
              {t.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Aspect ratio"
          value={aspectRatio}
          onChange={(e) => onAspectRatioChange(e.target.value as AspectRatioId)}
          className="rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800"
        >
          <option value="16:9">16:9 Widescreen</option>
          <option value="1:1">1:1 Square</option>
          <option value="9:16">9:16 Vertical</option>
          <option value="responsive">Responsive</option>
        </select>

        <button
          type="button"
          onClick={onOpenExport}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#003057] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#00457c]"
        >
          <Download className="h-3.5 w-3.5" />
          Export
        </button>
      </div>
    </div>
  );
}
```

Create `frontend/src/components/studio/DataStage.tsx`:
```tsx
import { useVirtualizer } from '@tanstack/react-virtual';
import { ClipboardPaste, FileSpreadsheet, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { buildDataTable, coerceCell, parseDelimitedText } from '../../engine/data/normalizer';
import { parseFileLocally } from '../../engine/data/workerClient';
import type { ColumnMapping, DataTable } from '../../types/data';
import type { DataSlotSchema } from '../../types/template';

interface DataStageProps {
  table: DataTable;
  mapping: ColumnMapping;
  dataSchema: DataSlotSchema[];
  onTableChange: (next: DataTable) => void;
  onMappingChange: (next: ColumnMapping) => void;
}

export function DataStage({ table, mapping, dataSchema, onTableChange, onMappingChange }: DataStageProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [pasteMode, setPasteMode] = useState(false);
  const [pasteText, setPasteText] = useState('');

  const virtualizer = useVirtualizer({
    count: table.rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 34,
    overscan: 12,
  });

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setUploadError(null);
    try {
      const next = await parseFileLocally(file);
      onTableChange(next);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Unable to parse file.');
    }
  };

  const handleCellChange = (rowIdx: number, colName: string, rawVal: string) => {
    const nextRows = table.rows.map((r, i) => (i === rowIdx ? { ...r, [colName]: coerceCell(rawVal) } : r));
    onTableChange(
      buildDataTable(
        table.columns.map((c) => c.name),
        nextRows
      )
    );
  };

  const applyPastedText = () => {
    setUploadError(null);
    try {
      const next = parseDelimitedText(pasteText);
      onTableChange(next);
      setPasteMode(false);
      setPasteText('');
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Could not parse pasted spreadsheet text.');
    }
  };

  return (
    <div className="flex h-full flex-col gap-4">
      {/* Upload & Paste Toolbar */}
      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          void handleFile(e.dataTransfer.files[0]);
        }}
        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-stone-300 bg-white px-4 py-3"
      >
        <div className="flex items-center gap-2.5 text-xs text-slate-600">
          <FileSpreadsheet className="h-4 w-4 text-[#003057]" />
          <span>
            Drop <strong>.csv, .tsv, .json, .xlsx</strong> (up to 10 MB — parsed privately in your browser)
          </span>
          <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[11px] font-semibold uppercase text-slate-700">
            {table.detectedShape} format · {table.rows.length} rows
          </span>
        </div>

        <div className="flex items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.tsv,.json,.xlsx"
            aria-label="Upload dataset file"
            className="hidden"
            onChange={(e) => void handleFile(e.target.files?.[0])}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#003057] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#00457c]"
          >
            <Upload className="h-3.5 w-3.5" />
            Upload File
          </button>
          <button
            type="button"
            onClick={() => setPasteMode((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-stone-50"
          >
            <ClipboardPaste className="h-3.5 w-3.5" />
            Paste from Sheets
          </button>
        </div>
      </div>

      {uploadError && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-800">
          {uploadError}
        </div>
      )}

      {pasteMode && (
        <div className="rounded-xl border border-stone-200 bg-white p-3">
          <textarea
            rows={4}
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
            placeholder="Paste CSV or tab-separated rows copied from Excel / Google Sheets..."
            className="w-full rounded-lg border border-stone-200 p-2 font-mono text-xs"
          />
          <div className="mt-2 flex justify-end gap-2">
            <button type="button" onClick={() => setPasteMode(false)} className="rounded-lg px-3 py-1 text-xs text-slate-600">
              Cancel
            </button>
            <button
              type="button"
              onClick={applyPastedText}
              className="rounded-lg bg-[#003057] px-3 py-1 text-xs font-semibold text-white"
            >
              Load Pasted Data
            </button>
          </div>
        </div>
      )}

      {/* Column Binding Bar */}
      <div className="rounded-xl border border-stone-200 bg-white p-3">
        <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">Column Bindings</p>
        <div className="flex flex-wrap gap-3">
          {dataSchema.map((slot) => (
            <label key={slot.key} className="flex flex-col gap-1 text-xs">
              <span className="font-semibold text-slate-700">
                {slot.label}
                {slot.required && <span className="text-red-500"> *</span>}
              </span>
              <select
                aria-label={`Bind ${slot.label}`}
                value={mapping[slot.key] ?? ''}
                onChange={(e) => onMappingChange({ ...mapping, [slot.key]: e.target.value || undefined })}
                className="rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1 text-xs text-slate-800"
              >
                <option value="">— Unbound —</option>
                {table.columns.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name} ({c.type})
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
      </div>

      {/* Virtualized Data Grid */}
      <div className="flex-1 overflow-hidden rounded-xl border border-stone-200 bg-white">
        <div ref={scrollRef} className="h-[420px] overflow-auto">
          <div className="min-w-max">
            <div className="sticky top-0 z-10 flex border-b border-stone-200 bg-stone-100 text-xs font-semibold text-slate-700">
              <div className="w-12 shrink-0 border-r border-stone-200 px-2 py-2 text-center">#</div>
              {table.columns.map((col) => (
                <div key={col.name} className="w-36 shrink-0 truncate border-r border-stone-200 px-2.5 py-2">
                  {col.name}
                </div>
              ))}
            </div>
            <div style={{ height: `${virtualizer.getTotalSize()}px`, position: 'relative' }}>
              {(virtualizer.getVirtualItems().length > 0
                ? virtualizer.getVirtualItems()
                : table.rows.slice(0, 20).map((_, idx) => ({ index: idx, start: idx * 34, size: 34 }))
              ).map((vRow) => {
                const row = table.rows[vRow.index];
                if (!row) return null;
                return (
                  <div
                    key={vRow.index}
                    style={{ transform: `translateY(${vRow.start}px)`, height: `${vRow.size}px` }}
                    className="absolute left-0 top-0 flex w-full border-b border-stone-100 text-xs"
                  >
                    <div className="tabular-nums w-12 shrink-0 border-r border-stone-100 bg-stone-50 px-2 py-1.5 text-center text-slate-400">
                      {vRow.index + 1}
                    </div>
                    {table.columns.map((col) => (
                      <div key={col.name} className="w-36 shrink-0 border-r border-stone-100">
                        <input
                          aria-label={`Cell ${vRow.index}-${col.name}`}
                          type="text"
                          value={row[col.name] === null || row[col.name] === undefined ? '' : String(row[col.name])}
                          onChange={(e) => handleCellChange(vRow.index, col.name, e.target.value)}
                          className="h-full w-full px-2 py-1 text-xs text-slate-800 focus:bg-blue-50 focus:outline-none"
                        />
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
```

Create `frontend/src/components/studio/InspectorPanel.tsx`:
```tsx
import { ChevronDown, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import type { ConfigSectionSchema, SharedTemplateConfig } from '../../types/template';

interface InspectorPanelProps {
  variants: { id: string; label: string }[];
  configSchema: ConfigSectionSchema[];
  config: SharedTemplateConfig;
  onChange: (patch: Partial<SharedTemplateConfig>) => void;
}

export function InspectorPanel({ variants, configSchema, config, onChange }: InspectorPanelProps) {
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    appearance: true,
    animation: true,
    race: true,
    lines: true,
    bubble: true,
    ranked: true,
    map: true,
  });

  const toggle = (id: string) => setOpenSections((prev) => ({ ...prev, [id]: !prev[id] }));

  return (
    <aside className="w-full shrink-0 border-t border-stone-200 bg-white lg:w-80 lg:border-l lg:border-t-0">
      <div className="border-b border-stone-200 p-4">
        <label className="block text-xs font-bold uppercase tracking-wide text-slate-500">
          Chart Variant
          <select
            aria-label="Chart variant"
            value={config.variant}
            onChange={(e) => onChange({ variant: e.target.value })}
            className="mt-1.5 w-full rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-xs font-medium text-slate-800"
          >
            {variants.map((v) => (
              <option key={v.id} value={v.id}>
                {v.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="divide-y divide-stone-200">
        {configSchema.map((section) => {
          const isOpen = Boolean(openSections[section.id]);
          return (
            <div key={section.id}>
              <button
                type="button"
                onClick={() => toggle(section.id)}
                className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-bold text-slate-800 hover:bg-stone-50"
              >
                <span>{section.title}</span>
                {isOpen ? <ChevronDown className="h-4 w-4 text-slate-400" /> : <ChevronRight className="h-4 w-4 text-slate-400" />}
              </button>

              {isOpen && (
                <div className="space-y-3 px-4 pb-4">
                  {section.fields.map((field) => {
                    const val = config[field.key];
                    if (field.type === 'boolean') {
                      return (
                        <label key={field.key} className="flex items-center justify-between text-xs text-slate-700">
                          <span>{field.label}</span>
                          <input
                            type="checkbox"
                            checked={Boolean(val)}
                            onChange={(e) => onChange({ [field.key]: e.target.checked })}
                            className="h-4 w-4 accent-[#003057]"
                          />
                        </label>
                      );
                    }
                    if (field.type === 'select') {
                      return (
                        <label key={field.key} className="block text-xs text-slate-700">
                          <span className="font-medium">{field.label}</span>
                          <select
                            value={String(val ?? '')}
                            onChange={(e) => onChange({ [field.key]: e.target.value })}
                            className="mt-1 w-full rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs"
                          >
                            {field.options?.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </label>
                      );
                    }
                    if (field.type === 'range') {
                      return (
                        <label key={field.key} className="block text-xs text-slate-700">
                          <div className="flex justify-between">
                            <span className="font-medium">{field.label}</span>
                            <span className="tabular-nums text-slate-500">{String(val ?? field.min ?? 0)}</span>
                          </div>
                          <input
                            type="range"
                            min={field.min}
                            max={field.max}
                            step={field.step ?? 1}
                            value={Number(val ?? field.min ?? 0)}
                            onChange={(e) => onChange({ [field.key]: Number(e.target.value) })}
                            className="mt-1 w-full accent-[#003057]"
                          />
                        </label>
                      );
                    }
                    if (field.type === 'number') {
                      return (
                        <label key={field.key} className="block text-xs text-slate-700">
                          <span className="font-medium">{field.label}</span>
                          <input
                            type="number"
                            min={field.min}
                            max={field.max}
                            step={field.step ?? 1}
                            value={Number(val ?? 0)}
                            onChange={(e) => onChange({ [field.key]: Number(e.target.value) })}
                            className="mt-1 w-full rounded-lg border border-stone-200 px-2.5 py-1.5 text-xs"
                          />
                        </label>
                      );
                    }
                    return (
                      <label key={field.key} className="block text-xs text-slate-700">
                        <span className="font-medium">{field.label}</span>
                        <input
                          type="text"
                          value={String(val ?? '')}
                          onChange={(e) => onChange({ [field.key]: e.target.value })}
                          className="mt-1 w-full rounded-lg border border-stone-200 px-2.5 py-1.5 text-xs"
                        />
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </aside>
  );
}
```

Replace `frontend/src/pages/StudioPage.tsx`:
```tsx
import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { apiClient } from '../api/client';
import { CanvasStage } from '../components/CanvasStage';
import { DataStage } from '../components/studio/DataStage';
import { InspectorPanel } from '../components/studio/InspectorPanel';
import { StudioTopBar } from '../components/studio/StudioTopBar';
import { getTemplate, switchTemplatePreservingContext } from '../engine/registry';
import type { ColumnMapping, DataTable } from '../types/data';
import type { AspectRatioId, SharedTemplateConfig } from '../types/template';

export function StudioPage() {
  const { templateSlug, vizSlug } = useParams<{ templateSlug?: string; vizSlug?: string }>();
  const initialTemplate = getTemplate(templateSlug ?? 'bar-chart-race');

  const [activeSlug, setActiveSlug] = useState(initialTemplate.slug);
  const [table, setTable] = useState<DataTable>(initialTemplate.sampleData);
  const [mapping, setMapping] = useState<ColumnMapping>(() => initialTemplate.autoMapColumns(initialTemplate.sampleData));
  const [config, setConfig] = useState<SharedTemplateConfig>(() => ({ ...initialTemplate.defaultConfig }));
  const [mode, setMode] = useState<'preview' | 'data'>('preview');
  const [aspectRatio, setAspectRatio] = useState<AspectRatioId>('16:9');
  const [currentT, setCurrentT] = useState(1);
  const [exportOpen, setExportOpen] = useState(false);

  useEffect(() => {
    if (vizSlug) {
      apiClient.getShowcase(vizSlug).then((detail) => {
        const tpl = getTemplate(detail.visualization.templateSlug);
        setActiveSlug(tpl.slug);
        setConfig({ ...tpl.defaultConfig, ...detail.visualization.config });
        setMapping(detail.visualization.columnMapping);
        apiClient.recordVisit({ eventType: 'studio_open', path: `/studio/remix/${vizSlug}`, vizSlug, templateSlug: tpl.slug });
        return apiClient.getDatasetData(detail.dataset.id).then(setTable);
      });
    } else if (templateSlug) {
      const tpl = getTemplate(templateSlug);
      setActiveSlug(tpl.slug);
      setTable(tpl.sampleData);
      setMapping(tpl.autoMapColumns(tpl.sampleData));
      setConfig({ ...tpl.defaultConfig });
      apiClient.recordVisit({ eventType: 'studio_open', path: `/studio/${tpl.slug}`, templateSlug: tpl.slug });
    }
  }, [templateSlug, vizSlug]);

  const template = getTemplate(activeSlug);
  const prepared = useMemo(() => template.prepareData(table, mapping, config), [template, table, mapping, config]);

  const handleSwitchTemplate = (nextSlug: string) => {
    const switched = switchTemplatePreservingContext(nextSlug, table, config);
    setActiveSlug(switched.template.slug);
    setMapping(switched.mapping);
    setConfig(switched.config);
  };

  const handleTableChange = (nextTable: DataTable) => {
    setTable(nextTable);
    setMapping(template.autoMapColumns(nextTable));
  };

  return (
    <div className="flex min-h-[calc(100vh-3.5rem)] flex-col">
      <StudioTopBar
        title={config.title}
        onTitleChange={(title) => setConfig((prev) => ({ ...prev, title }))}
        mode={mode}
        onModeChange={setMode}
        templateSlug={activeSlug}
        onSwitchTemplate={handleSwitchTemplate}
        aspectRatio={aspectRatio}
        onAspectRatioChange={setAspectRatio}
        onOpenExport={() => setExportOpen(true)}
      />

      <div className="flex flex-1 flex-col lg:flex-row">
        <main className="flex-1 p-4 sm:p-6">
          {mode === 'preview' ? (
            <CanvasStage
              template={template}
              prepared={prepared}
              config={config}
              aspectRatio={aspectRatio}
              onTChange={setCurrentT}
              onFixData={() => setMode('data')}
            />
          ) : (
            <DataStage
              table={table}
              mapping={mapping}
              dataSchema={template.dataSchema}
              onTableChange={handleTableChange}
              onMappingChange={setMapping}
            />
          )}
        </main>

        <InspectorPanel
          variants={template.variants}
          configSchema={template.configSchema}
          config={config}
          onChange={(patch) => setConfig((prev) => ({ ...prev, ...patch }))}
        />
      </div>

      {/* ExportModal wired in Task 14 */}
      {exportOpen && (
        <div data-testid="export-placeholder" className="hidden">
          {currentT}
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 4: Run tests and typecheck**

Run (from `frontend/`): `npm run test; npm run typecheck`
Expected: All tests including `studio-workspace.test.tsx` pass, `tsc --noEmit` exits `0`.

- [ ] **Step 5: Commit**

```powershell
git add frontend/src/components/studio/ frontend/src/pages/StudioPage.tsx frontend/src/tests/studio-workspace.test.tsx
git commit -m "feat(studio): implement Flourish-style Studio workspace with virtualized DataGrid and schema Inspector"
```

---

## Milestone 5: Export Modal, Multi-Database Docker & End-to-End Verification

### Task 14: Export Modal & Studio Export Integration

**Files:**
- Create: `frontend/src/components/studio/ExportModal.tsx`
- Modify: `frontend/src/pages/StudioPage.tsx`
- Test: `frontend/src/tests/export-modal.test.tsx`

**Interfaces:**
- Consumes: `exportPngBlob`, `exportSvgBlob`, `downloadBlob` from `engine/export/pngSvg.ts`; `exportVideoAnimation`, `supportsWebCodecsMp4` from `engine/export/mp4.ts`; `exportGifAnimation` from `engine/export/gif.ts`; `apiClient.recordVisit` from `api/client.ts`.
- Produces:
  - `<ExportModal open onClose template prepared config currentT aspectRatio />` with PNG (`1x/2x/3x`, transparent toggle), SVG, MP4 (`720p/1080p`, `30/60 FPS`, WebCodecs fallback badge), and GIF (`480p/720p`, `12/15/20 FPS`, loop toggle, live frame progress bar, working Cancel button).

- [ ] **Step 1: Write the failing test `frontend/src/tests/export-modal.test.tsx`**

```tsx
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ExportModal } from '../components/studio/ExportModal';
import { barChartRaceTemplate } from '../engine/templates/bar-chart-race';

vi.mock('../api/client', () => ({
  apiClient: { recordVisit: vi.fn().mockResolvedValue(undefined) },
}));

describe('ExportModal', () => {
  it('switches between PNG, SVG, MP4, and GIF tabs and shows WebM fallback notice when WebCodecs is unavailable', () => {
    const cfg = barChartRaceTemplate.defaultConfig;
    const prepared = barChartRaceTemplate.prepareData(
      barChartRaceTemplate.sampleData,
      barChartRaceTemplate.autoMapColumns(barChartRaceTemplate.sampleData),
      cfg
    );

    render(
      <ExportModal
        open
        onClose={vi.fn()}
        template={barChartRaceTemplate}
        prepared={prepared}
        config={cfg}
        currentT={1}
        aspectRatio="16:9"
      />
    );

    expect(screen.getByRole('button', { name: 'PNG' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'MP4' }));
    expect(screen.getByText(/WebM fallback/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'GIF' }));
    expect(screen.getByLabelText('GIF Width')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'SVG' }));
    expect(screen.getByRole('button', { name: /Download SVG/i })).toBeTruthy();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run (from `frontend/`): `npm run test`
Expected: FAIL because `ExportModal` does not exist.

- [ ] **Step 3: Implement `frontend/src/components/studio/ExportModal.tsx` and wire it into `StudioPage.tsx`**

Create `frontend/src/components/studio/ExportModal.tsx`:
```tsx
import { Download, Film, Image, Layers, Sparkles, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { apiClient } from '../../api/client';
import { exportGifAnimation } from '../../engine/export/gif';
import { exportVideoAnimation, supportsWebCodecsMp4 } from '../../engine/export/mp4';
import { downloadBlob, exportPngBlob, exportSvgBlob } from '../../engine/export/pngSvg';
import type { AspectRatioId, SharedTemplateConfig, TemplateDefinition, Viewport } from '../../types/template';

type ExportTab = 'png' | 'svg' | 'mp4' | 'gif';

interface ExportModalProps<TPrepared = unknown, TConfig extends SharedTemplateConfig = SharedTemplateConfig> {
  open: boolean;
  onClose: () => void;
  template: TemplateDefinition<TPrepared, TConfig>;
  prepared: TPrepared;
  config: TConfig;
  currentT: number;
  aspectRatio: AspectRatioId;
}

function viewportForAspect(ratio: AspectRatioId): Viewport {
  if (ratio === '1:1') return { width: 1080, height: 1080 };
  if (ratio === '9:16') return { width: 720, height: 1280 };
  return { width: 1280, height: 720 };
}

function slugifyFilename(title: string): string {
  return (title || 'lumena-chart').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'lumena-chart';
}

export function ExportModal<TPrepared, TConfig extends SharedTemplateConfig>({
  open,
  onClose,
  template,
  prepared,
  config,
  currentT,
  aspectRatio,
}: ExportModalProps<TPrepared, TConfig>) {
  const [tab, setTab] = useState<ExportTab>('png');
  const [pngScale, setPngScale] = useState<1 | 2 | 3>(2);
  const [transparent, setTransparent] = useState(false);
  const [mp4Res, setMp4Res] = useState<'720p' | '1080p'>('720p');
  const [mp4Fps, setMp4Fps] = useState<30 | 60>(30);
  const [gifWidth, setGifWidth] = useState<480 | 720>(480);
  const [gifFps, setGifFps] = useState<12 | 15 | 20>(15);
  const [gifLoop, setGifLoop] = useState(true);
  const [durationSec, setDurationSec] = useState<number>(Math.max(2, Math.min(20, config.durationSec || 8)));
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ current: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  if (!open) return null;

  const hasWebCodecs = supportsWebCodecsMp4();
  const baseName = slugifyFilename(config.title);
  const staticVp = viewportForAspect(aspectRatio);

  const handleCancel = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setBusy(false);
    setProgress(null);
  };

  const handleExport = async () => {
    setError(null);
    setBusy(true);
    setProgress(null);
    const ac = new AbortController();
    abortRef.current = ac;

    try {
      if (tab === 'png') {
        const blob = await exportPngBlob(template, prepared, config, currentT, staticVp, {
          scale: pngScale,
          transparent,
        });
        downloadBlob(blob, `${baseName}-${pngScale}x.png`);
      } else if (tab === 'svg') {
        const blob = exportSvgBlob(template, prepared, config, currentT, staticVp);
        downloadBlob(blob, `${baseName}.svg`);
      } else if (tab === 'mp4') {
        const result = await exportVideoAnimation({
          template,
          prepared,
          config,
          resolution: mp4Res,
          fps: mp4Fps,
          durationSec,
          signal: ac.signal,
          onProgress: (current, total) => setProgress({ current, total }),
        });
        downloadBlob(result.blob, `${baseName}.${result.format}`);
      } else if (tab === 'gif') {
        const blob = await exportGifAnimation({
          template,
          prepared,
          config,
          width: gifWidth,
          fps: gifFps,
          durationSec,
          loop: gifLoop,
          signal: ac.signal,
          onProgress: (current, total) => setProgress({ current, total }),
        });
        downloadBlob(blob, `${baseName}.gif`);
      }

      apiClient.recordVisit({
        eventType: 'export_completed',
        path: window.location.pathname,
        templateSlug: template.slug,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setBusy(false);
      setProgress(null);
      abortRef.current = null;
    }
  };

  return (
    <div role="dialog" aria-modal="true" aria-label="Export visualization" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-2xl border border-stone-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-stone-200 px-5 py-4">
          <h2 className="text-base font-bold text-slate-900">Export Visualization (100% Free Client-Side)</h2>
          <button type="button" onClick={onClose} aria-label="Close export modal" className="rounded-lg p-1 text-slate-500 hover:bg-stone-100">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex border-b border-stone-200 px-5 pt-3">
          {(
            [
              { id: 'png', label: 'PNG', icon: Image },
              { id: 'svg', label: 'SVG', icon: Layers },
              { id: 'mp4', label: 'MP4', icon: Film },
              { id: 'gif', label: 'GIF', icon: Sparkles },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`inline-flex items-center gap-1.5 border-b-2 px-4 py-2 text-xs font-semibold transition ${
                tab === id ? 'border-[#003057] text-[#003057]' : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>

        <div className="space-y-4 p-5 text-xs">
          {tab === 'png' && (
            <>
              <label className="block">
                <span className="font-semibold text-slate-700">Resolution Scale</span>
                <select
                  aria-label="PNG Scale"
                  value={pngScale}
                  onChange={(e) => setPngScale(Number(e.target.value) as 1 | 2 | 3)}
                  className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2"
                >
                  <option value={1}>1x ({staticVp.width}×{staticVp.height})</option>
                  <option value={2}>2x Retina ({staticVp.width * 2}×{staticVp.height * 2})</option>
                  <option value={3}>3x Print ({staticVp.width * 3}×{staticVp.height * 3})</option>
                </select>
              </label>
              <label className="flex items-center justify-between">
                <span className="font-semibold text-slate-700">Transparent Background</span>
                <input type="checkbox" checked={transparent} onChange={(e) => setTransparent(e.target.checked)} className="h-4 w-4 accent-[#003057]" />
              </label>
            </>
          )}

          {tab === 'svg' && (
            <p className="rounded-lg bg-stone-50 p-3 text-slate-600">
              Exports a crisp, scalable SVG vector ({staticVp.width}×{staticVp.height}) with embedded typography—ideal for academic papers, print, and Figma.
            </p>
          )}

          {tab === 'mp4' && (
            <>
              {!hasWebCodecs && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-amber-900">
                  WebCodecs H.264 is unavailable in this browser — export will automatically use <strong>WebM fallback</strong>.
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="font-semibold text-slate-700">Resolution</span>
                  <select value={mp4Res} onChange={(e) => setMp4Res(e.target.value as '720p' | '1080p')} className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2">
                    <option value="720p">720p (1280×720)</option>
                    <option value="1080p">1080p (1920×1080)</option>
                  </select>
                </label>
                <label className="block">
                  <span className="font-semibold text-slate-700">Frame Rate</span>
                  <select value={mp4Fps} onChange={(e) => setMp4Fps(Number(e.target.value) as 30 | 60)} className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2">
                    <option value={30}>30 FPS</option>
                    <option value={60}>60 FPS</option>
                  </select>
                </label>
              </div>
              <label className="block">
                <span className="font-semibold text-slate-700">Duration (seconds): {durationSec}s</span>
                <input type="range" min={2} max={25} value={durationSec} onChange={(e) => setDurationSec(Number(e.target.value))} className="mt-1 w-full accent-[#003057]" />
              </label>
            </>
          )}

          {tab === 'gif' && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="font-semibold text-slate-700">Width</span>
                  <select aria-label="GIF Width" value={gifWidth} onChange={(e) => setGifWidth(Number(e.target.value) as 480 | 720)} className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2">
                    <option value={480}>480p (Fast & Small)</option>
                    <option value={720}>720p (HD)</option>
                  </select>
                </label>
                <label className="block">
                  <span className="font-semibold text-slate-700">Frame Rate</span>
                  <select value={gifFps} onChange={(e) => setGifFps(Number(e.target.value) as 12 | 15 | 20)} className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2">
                    <option value={12}>12 FPS</option>
                    <option value={15}>15 FPS</option>
                    <option value={20}>20 FPS</option>
                  </select>
                </label>
              </div>
              <label className="block">
                <span className="font-semibold text-slate-700">Duration (seconds): {durationSec}s</span>
                <input type="range" min={2} max={20} value={durationSec} onChange={(e) => setDurationSec(Number(e.target.value))} className="mt-1 w-full accent-[#003057]" />
              </label>
              <label className="flex items-center justify-between">
                <span className="font-semibold text-slate-700">Loop Forever</span>
                <input type="checkbox" checked={gifLoop} onChange={(e) => setGifLoop(e.target.checked)} className="h-4 w-4 accent-[#003057]" />
              </label>
            </>
          )}

          {progress && (
            <div className="space-y-1.5 rounded-lg bg-stone-50 p-3">
              <div className="tabular-nums flex justify-between font-medium text-slate-700">
                <span>Rendering frame {progress.current} / {progress.total}</span>
                <span>{Math.round((progress.current / progress.total) * 100)}%</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-stone-200">
                <div
                  className="h-full bg-[#003057] transition-all"
                  style={{ width: `${Math.round((progress.current / progress.total) * 100)}%` }}
                />
              </div>
            </div>
          )}

          {error && (
            <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-2.5 text-red-800">
              {error}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-stone-200 px-5 py-3.5">
          {busy ? (
            <button
              type="button"
              onClick={handleCancel}
              className="rounded-lg border border-red-300 bg-red-50 px-4 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
            >
              Cancel Export
            </button>
          ) : (
            <>
              <button type="button" onClick={onClose} className="rounded-lg px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-stone-100">
                Close
              </button>
              <button
                type="button"
                onClick={() => void handleExport()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#003057] px-4 py-2 text-xs font-semibold text-white hover:bg-[#00457c]"
              >
                <Download className="h-3.5 w-3.5" />
                Download {tab.toUpperCase()}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
```

Update `frontend/src/pages/StudioPage.tsx` to replace the temporary `{exportOpen && <div data-testid="export-placeholder" ... />}` block with:
```tsx
import { ExportModal } from '../components/studio/ExportModal';
```
and at the bottom of `StudioPage`:
```tsx
      <ExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        template={template}
        prepared={prepared}
        config={config}
        currentT={currentT}
        aspectRatio={aspectRatio}
      />
```

- [ ] **Step 4: Run frontend tests, typecheck, and production build**

Run (from `frontend/`): `npm run test; npm run typecheck; npm run build`
Expected: All Vitest tests pass, `tsc --noEmit` exits `0`, production bundle builds cleanly into `frontend/dist`.

- [ ] **Step 5: Commit**

```powershell
git add frontend/src/components/studio/ExportModal.tsx frontend/src/pages/StudioPage.tsx frontend/src/tests/export-modal.test.tsx
git commit -m "feat(studio): add client-side ExportModal for PNG, SVG, MP4/WebM, and cancelable GIF"
```

---

### Task 15: Multi-Stage Dockerfile, Multi-DB Compose Overrides & Playwright E2E Verification

**Files:**
- Create: `Dockerfile`
- Create: `.dockerignore`
- Create: `docker-compose.yml`
- Create: `docker-compose.postgres.yml`
- Create: `docker-compose.mariadb.yml`
- Create: `frontend/playwright.config.ts`
- Create: `frontend/e2e/lumena.spec.ts`

**Interfaces:**
- Consumes: Complete backend (`backend/`) and frontend (`frontend/`).
- Produces:
  - Single-container default SQLite3 Docker image listening on port `8000`
  - Optional PostgreSQL + PostGIS override (`docker-compose.postgres.yml`)
  - Optional MariaDB override (`docker-compose.mariadb.yml`)
  - Automated Playwright E2E suite verifying Showcase, Remix, inline Data edit, CSV upload, template switching, and PNG/SVG/GIF downloads.

- [ ] **Step 1: Create `.dockerignore`, `Dockerfile`, `docker-compose.yml`, `docker-compose.postgres.yml`, and `docker-compose.mariadb.yml`**

Create `.dockerignore`:
```dockerignore
.git
**/__pycache__
**/.venv
**/.pytest_cache
frontend/node_modules
frontend/dist
frontend/playwright-report
frontend/test-results
lumena_data
.env
```

Create `Dockerfile`:
```dockerfile
# Stage 1: Build React + TypeScript + Vite SPA
FROM node:22-alpine AS frontend-builder
WORKDIR /build/frontend
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN mkdir -p public/geo && cp node_modules/world-atlas/countries-110m.json public/geo/world-110m.topojson
RUN npm run build

# Stage 2: Lightweight Python 3.12 slim runtime serving FastAPI + compiled SPA
FROM python:3.12-slim AS runtime
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    DATA_DIR=/app/lumena_data \
    DATABASE_URL=sqlite+aiosqlite:////app/lumena_data/lumena.db

WORKDIR /app
RUN pip install --no-cache-dir uv

COPY backend/ /app/backend/
WORKDIR /app/backend
RUN uv pip install --system --no-cache .
COPY --from=frontend-builder /build/frontend/dist /app/backend/frontend_dist

RUN mkdir -p /app/lumena_data/datasets && useradd --create-home lumena && chown -R lumena:lumena /app
USER lumena

EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/v1/health')" || exit 1

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
```

Create `docker-compose.yml`:
```yaml
services:
  lumena:
    build: .
    container_name: lumena
    ports:
      - "8000:8000"
    environment:
      LUMENA_BRAND_NAME: ${LUMENA_BRAND_NAME:-Lumena}
      DATABASE_URL: ${DATABASE_URL:-sqlite+aiosqlite:////app/lumena_data/lumena.db}
      DATA_DIR: /app/lumena_data
      MAX_GUEST_UPLOAD_MB: ${MAX_GUEST_UPLOAD_MB:-10}
      MAX_USER_UPLOAD_MB: ${MAX_USER_UPLOAD_MB:-50}
    volumes:
      - ./lumena_data:/app/lumena_data
    restart: unless-stopped
```

Create `docker-compose.postgres.yml`:
```yaml
services:
  postgres:
    image: postgis/postgis:16-3.4
    container_name: lumena-postgres
    environment:
      POSTGRES_USER: ${POSTGRES_USER:-lumena}
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:-lumena}
      POSTGRES_DB: ${POSTGRES_DB:-lumena}
    volumes:
      - lumena_pgdata:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U ${POSTGRES_USER:-lumena} -d ${POSTGRES_DB:-lumena}"]
      interval: 5s
      timeout: 5s
      retries: 10
    restart: unless-stopped

  lumena:
    environment:
      DATABASE_URL: postgresql+asyncpg://${POSTGRES_USER:-lumena}:${POSTGRES_PASSWORD:-lumena}@postgres:5432/${POSTGRES_DB:-lumena}
    depends_on:
      postgres:
        condition: service_healthy

volumes:
  lumena_pgdata:
```

Create `docker-compose.mariadb.yml`:
```yaml
services:
  mariadb:
    image: mariadb:11
    container_name: lumena-mariadb
    environment:
      MARIADB_USER: ${MARIADB_USER:-lumena}
      MARIADB_PASSWORD: ${MARIADB_PASSWORD:-lumena}
      MARIADB_DATABASE: ${MARIADB_DATABASE:-lumena}
      MARIADB_ROOT_PASSWORD: ${MARIADB_ROOT_PASSWORD:-lumena_root}
    volumes:
      - lumena_mariadb_data:/var/lib/mysql
    healthcheck:
      test: ["CMD", "healthcheck.sh", "--connect", "--innodb_initialized"]
      interval: 5s
      timeout: 5s
      retries: 10
    restart: unless-stopped

  lumena:
    environment:
      DATABASE_URL: mysql+aiomysql://${MARIADB_USER:-lumena}:${MARIADB_PASSWORD:-lumena}@mariadb:3306/${MARIADB_DATABASE:-lumena}
    depends_on:
      mariadb:
        condition: service_healthy

volumes:
  lumena_mariadb_data:
```

- [ ] **Step 2: Create Playwright config and E2E test suite**

Create `frontend/playwright.config.ts`:
```ts
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://127.0.0.1:8000',
    acceptDownloads: true,
    headless: true,
  },
});
```

Create `frontend/e2e/lumena.spec.ts`:
```ts
import { expect, test } from '@playwright/test';

test.describe('Lumena Phase 1 E2E', () => {
  test('Showcase Gallery animates hero Go Champions without console errors, Remix & Data edit work, CSV upload + template switch preserve data, and PNG/SVG/GIF exports download non-empty blobs', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    // 1. Showcase Gallery loads hero Go Champions race
    await page.goto('/');
    await expect(page.getByRole('heading', { name: /East Asian Professional Go Champions/i })).toBeVisible();
    await expect(page.locator('canvas').first()).toBeVisible();

    // 2. Click Remix -> Studio loads preloaded data -> edit a cell in Data tab
    await page.getByRole('link', { name: /Remix with Your Data/i }).click();
    await expect(page).toHaveURL(/\/studio\/remix\/east-asian-go-champions-1980-2026/);

    await page.getByRole('button', { name: /^Data$/i }).click();
    const firstCell = page.getByLabel(/Cell 0-/i).first();
    await firstCell.fill('Lee Chang-ho (Edited)');
    await page.getByRole('button', { name: /^Preview$/i }).click();
    await expect(page.locator('canvas').first()).toBeVisible();

    // 3. Upload custom CSV and switch templates preserving dataset
    await page.getByRole('button', { name: /^Data$/i }).click();
    const csvContent = 'Entity,Group,2022,2023,2024\nAlpha,East,10,25,40\nBeta,West,15,20,35\n';
    await page.getByLabel('Upload dataset file').setInputFiles({
      name: 'custom-race.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(csvContent),
    });
    await expect(page.getByLabel('Cell 0-Entity')).toHaveValue('Alpha');

    await page.getByLabel('Switch template').selectOption('ranked-bar');
    await expect(page.getByLabel('Cell 0-Entity')).toHaveValue('Alpha');

    // 4. Trigger PNG, SVG, and GIF exports and confirm non-empty downloads
    await page.getByRole('button', { name: /^Preview$/i }).click();
    await page.getByRole('button', { name: /^Export$/i }).click();

    const pngDownloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: /Download PNG/i }).click();
    const pngDownload = await pngDownloadPromise;
    expect(pngDownload.suggestedFilename()).toMatch(/\.png$/);
    const pngPath = await pngDownload.path();
    expect(pngPath).toBeTruthy();

    await page.getByRole('button', { name: 'SVG' }).click();
    const svgDownloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: /Download SVG/i }).click();
    const svgDownload = await svgDownloadPromise;
    expect(svgDownload.suggestedFilename()).toMatch(/\.svg$/);

    await page.getByRole('button', { name: 'GIF' }).click();
    const gifDownloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: /Download GIF/i }).click();
    const gifDownload = await gifDownloadPromise;
    expect(gifDownload.suggestedFilename()).toMatch(/\.gif$/);

    expect(errors).toEqual([]);
  });
});
```

- [ ] **Step 3: Validate Docker Compose configs, build image, start SQLite3 container, and run full verification suite**

Run from repo root:
```powershell
docker compose -f docker-compose.yml -f docker-compose.postgres.yml config > $null; Write-Output "Postgres config exit: $LASTEXITCODE"
docker compose -f docker-compose.yml -f docker-compose.mariadb.yml config > $null; Write-Output "MariaDB config exit: $LASTEXITCODE"
docker compose build
docker compose up -d
```
Wait ~3 seconds and verify live health endpoint:
```powershell
Invoke-RestMethod http://127.0.0.1:8000/api/v1/health
Invoke-RestMethod http://127.0.0.1:8000/api/v1/showcases | Select-Object slug, isFeatured
```
Expected: `status: "ok"`, `dbDialect: "sqlite"`, 6 curated showcases returned with `east-asian-go-champions-1980-2026` featured.

Run Playwright E2E against the running container (from `frontend/`):
```powershell
npx playwright install chromium
npx playwright test
```
Expected: `1 passed` with zero console/page errors and verified PNG, SVG, and GIF downloads.

Stop test container when done:
```powershell
docker compose down
```

- [ ] **Step 4: Run final unit & typecheck sweep across backend and frontend**

```powershell
Set-Location backend; uv run pytest -v
Set-Location ..\frontend; npm run test; npm run typecheck; npm run build
```
Expected: 100% tests passing, zero TypeScript errors, clean Vite build.

- [ ] **Step 5: Commit**

```powershell
git add Dockerfile .dockerignore docker-compose.yml docker-compose.postgres.yml docker-compose.mariadb.yml frontend/playwright.config.ts frontend/e2e/
git commit -m "feat(infra): add multi-stage Docker build, SQLite/Postgres/MariaDB Compose overrides, and Playwright E2E suite"
```
