# Lumena — Agent & Engineering Guide (`AGENTS.md`)

This repository contains **Lumena**, a free, lightweight, open-to-the-world interactive and animated data visualization platform (FastAPI + SQLAlchemy 2.0 backend, React + TypeScript + Canvas/SVG template engine frontend).

Read [docs/superpowers/specs/2026-12-29-lumena-phase1-design.md](docs/superpowers/specs/2026-12-29-lumena-phase1-design.md) before making architectural changes.

---

## 1. Repository Conventions & Git Workflow

- **Default branch:** Always use `master` (never `main`).
- **Commit style & versioning (`versioning-prefixed`):** Plain `m.n.p` root `VERSION` file + automated `.githooks/` (`git config core.hooksPath .githooks`).
  - Commit subjects are prefixed automatically with `v<m.n.p> ` (no build number in subject), e.g., `v0.1.1 feat: ...`.
  - Build metadata is appended in the `Alfazen-Build: v<m.n.p>+<yymmddc>` trailer (UTC date + daily counter `1`–`9`, `a`–`z`).
  - Bump `VERSION` and stage it on `feat`/`fix` commits only (`n` and `p` are 1-digit `0`–`9` with base-10 rollover: `0.1.9` → `0.2.0`, `0.9.9` → `1.0.0`). Leave `VERSION` unchanged on `perf`/`docs`/`chore`/`style`/`refactor`/`test` (`commit-msg` enforces both rules).
- **Keep dependencies minimal:** Prefer standard library and already-installed packages. Never add server-side video/image rendering dependencies (FFmpeg, Pillow, Playwright-as-renderer) — all exports run client-side in the browser.
- **Single-container default:** Production Docker must run cleanly on port `4050` with SQLite3 and zero external services required.

---

## 2. Architecture & Directory Boundaries

```text
lumena/
├── backend/                  # Python >=3.12 (3.12 in Docker), FastAPI, SQLAlchemy 2.0, Alembic
│   ├── app/
│   │   ├── config.py         # Pydantic settings (DATABASE_URL, DATA_DIR, upload limits)
│   │   ├── db/               # Engine/session factory + ANSI-portable ORM models
│   │   ├── schemas/          # Pydantic v2 request/response DTOs
│   │   ├── routers/          # REST endpoints under /api/v1/*
│   │   └── services/         # Dataset parser, seed loader, visit logger
│   ├── alembic/              # Database migrations (portable across SQLite/Postgres/MariaDB)
│   ├── seeds/                # Curated showcase CSVs + manifest.json
│   └── tests/                # pytest + httpx async tests
├── frontend/                 # React + TypeScript + Vite
│   ├── public/geo/           # Bundled Natural Earth world-110m.topojson
│   ├── src/
│   │   ├── api/              # Typed REST client for /api/v1/*
│   │   ├── types/            # Shared DataTable, TemplateDefinition, Config schemas
│   │   ├── engine/
│   │   │   ├── data/         # Wide/Long normalizer, missing-value filler, Web Worker parser
│   │   │   ├── primitives/   # Palettes, formatting, motion, editorial frame, playback
│   │   │   ├── export/       # Client-side PNG, SVG, WebCodecs MP4 / WebM fallback, Worker GIF
│   │   │   ├── templates/    # Isolated Flagship template plugins
│   │   │   └── registry.ts   # Central template registry & context-preserving switcher
│   │   ├── components/       # CanvasStage, PlaybackBar, Studio DataStage, Inspector, ExportModal
│   │   ├── pages/            # ShowcaseHome, ShowcaseViewer, TemplatePicker, StudioPage
│   │   └── tests/            # Vitest unit/component tests
│   └── e2e/                  # Playwright end-to-end specs
└── docs/superpowers/         # Design specs and implementation plans
```

---

## 3. Non-Negotiable Engineering Invariants

### Database Portability (SQLite3 / PostgreSQL+PostGIS / MariaDB)
- Use strictly ANSI-portable SQLAlchemy 2.0 column types (`String`, `Integer`, `Text`, `Boolean`, `DateTime`, `JSON`) for all core tables (`templates`, `datasets`, `visualizations`, `visit_logs`).
- Never use dialect-specific types (`JSONB`, `UUID` native type, `ARRAY`, `ENUM`) in core migrations.
- Always store explicit string lengths on `String(N)` columns (required by MariaDB).
- Keep Phase 2–3 forward-compatibility columns (`owner_id`, `enabled`, `sort_order`) intact on core models.
- Never store raw dataset BLOBs in the database; persist files under `DATA_DIR/datasets/` and validate all resolved paths against `DATA_DIR` to prevent path traversal.
- Seed loading must be idempotent: restarting the server must never duplicate templates, datasets, or showcases.

### Privacy & Security
- **Guest upload privacy:** Anonymous guest files (`<= 10 MB`) parse locally inside the browser Web Worker by default and are never uploaded unless the user explicitly triggers a server action.
- **Server-side size enforcement:** `/api/v1/datasets/parse` must enforce `MAX_GUEST_UPLOAD_MB` while streaming chunks (never trust `Content-Length` alone). Return `413` on oversize and `400` on disallowed file extensions or unparseable files.
- **No raw IPs:** `visit_logs.session_hash` must be a daily-salted non-reversible SHA-256 hash; never persist raw client IP addresses.
- **SVG XSS safety:** Every dynamic string interpolated into SVG output must pass through `escapeXml()`.

### Modular Template Engine Contract
- Every template plugin in `frontend/src/engine/templates/<slug>/` must implement `TemplateDefinition<TPrepared, TConfig>`:
  - `autoMapColumns(table)`
  - `prepareData(table, mapping, config)`
  - `renderFrame(ctx, prepared, config, t, viewport)` — **pure & deterministic** for any `t ∈ [0, 1]` (no hidden mutable animation state inside `renderFrame`, so export frames match live playback pixel-for-pixel).
  - `renderSvg(prepared, config, t, viewport)` — clean, self-contained XML with escaped text.
  - `hitTest(x, y, prepared, config, t, viewport)` — returns interactive tooltip metadata or `null`.
- All templates must expose declarative `dataSchema` and `configSchema` so the Studio Inspector (and Phase 4 AI Assistant) operate without template-specific UI hardcoding.
- Default visible entity count for race/bar charts is `12` (configurable up to `30`) so datasets with 200+ entities stay legible and smooth at `60 FPS`.
- Use tabular numerals (`tabular-nums`) for animated numeric counters and axes.
- Colorblind-safe palettes (*Okabe-Ito*, *Viridis*) must remain first-class options alongside *Editorial Classic*, *Old Gold & Navy*, and *Warm Sunset*.

### Frontend UI & Accessibility
- Virtualize Data Grid rows (`@tanstack/react-virtual`) so 50,000+ row tables scroll smoothly.
- Malformed datasets or missing required column bindings must display a recoverable non-blocking stage banner with a **"Fix in Data Tab"** action rather than crashing.
- Provide keyboard shortcuts for playback (`Space` play/pause, `ArrowLeft`/`ArrowRight` step) and live ARIA chart summaries on the visualization stage.

---

## 4. Development & Verification Commands

### Backend (from `backend/`)
```powershell
uv sync --extra dev
uv run alembic upgrade head
uv run pytest -v
uv run uvicorn app.main:app --reload --port 4050
```

### Frontend (from `frontend/`)
```powershell
npm install
npm run test          # Vitest unit & component suite
npm run typecheck     # tsc --noEmit
npm run build         # Production Vite bundle -> frontend/dist
npm run dev           # Vite dev server on :5173 (proxies /api -> :4050)
npx playwright test   # E2E verification suite
```

### Docker (from repo root)
```powershell
docker compose build
docker compose up -d
# Optional database overrides:
docker compose -f docker-compose.yml -f docker-compose.postgres.yml config
docker compose -f docker-compose.yml -f docker-compose.mariadb.yml config
```

---

## 5. Testing Expectations (TDD)

- Write failing tests before implementing behavior for both backend (`pytest` + `httpx.AsyncClient`) and frontend (`vitest`).
- Every new template must include unit tests covering: Wide/Long auto-mapping, `prepareData` edge cases (single row, ties, missing/negative values), deterministic `renderSvg` at `t = 0, 0.5, 1`, and `hitTest` bounds.
- Run full test suites and typechecks before claiming any task complete.
