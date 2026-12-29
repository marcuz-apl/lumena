# Lumena — Phase 1 Design Specification (Core Platform, Showcase & Studio)

**Date:** 2026-12-29  
**Product Name:** Lumena  
**Status:** Draft for User Review  
**Scope:** Phase 1 of 4 (Built-in Showcase Gallery, Modular Template Engine, BYO Data Studio, Client-Side Export, Portable SQLite3 / PostgreSQL+PostGIS / MariaDB Docker Foundation)

---

## 1. Vision & Phased Roadmap

**Lumena** is a completely free, lightweight, open-to-the-world web platform for interactive and animated data visualization and storytelling—created in tribute to the founder's Master of Science in Data Analytics journey at Georgia Tech during the 2019–2022 COVID-19 era.

Inspired by Flourish Studio (`flourish.studio`), Lumena serves two primary audiences from a single clean platform:
1. **Curious Visitors (Showcase-First):** People who arrive to watch, explore, and share captivating animated and interactive visualizations powered by curated public datasets (e.g., *East Asian Professional Go Champions 1980–2026*, WHO, Worldometers, Wikipedia, World Bank).
2. **Creators & Analysts (Studio):** Anyone who wants to remix a showcase or drop in their own CSV/TSV/JSON/XLSX dataset, customize colors/typography/animation without writing code, and export high-resolution PNG, SVG, GIF, or MP4 files at zero cost.

### Four-Phase Decomposition
| Phase | Focus | Key Deliverables |
|---|---|---|
| **Phase 1 (This Spec)** | **Core Platform & Showcase** | Public Showcase Gallery, Template Picker, Frame-Driven Template Engine (Flagship 6 templates with Flourish-style variants), BYO Data Studio (≤10 MB guest upload + local Web Worker parsing + inline Data Grid), Client-Side Export (PNG/SVG/MP4/GIF), portable SQLite3 / PostgreSQL+PostGIS / MariaDB backend & Docker Compose overrides. |
| **Phase 2** | **Accounts, Quotas & Stories** | User registration/auth, 50 MB registered upload quota, saved/forked visualizations, public shareable links, responsive `<iframe>` embeds, and multi-slide Data Stories. |
| **Phase 3** | **Admin Panel & Data Curation** | Authenticated Admin UI to enable/order templates, publish & refresh curated showcase datasets (Worldometers/WHO/Wikipedia importers), inspect `visit_logs` analytics, and manage users/quotas. |
| **Phase 4** | **AI Workspace Assistant** | Conversational assistant inside Studio that reads the dataset profile + template `dataSchema`/`configSchema` to recommend templates, map columns, and apply style/animation edits via structured JSON patches. |

---

## 2. Phase 1 Product Requirements (PRD)

### 2.1 User Journeys
1. **Browse & Watch Showcase (`/` and `/v/:slug`):**
   - Visitors land on a curated Showcase Gallery filterable by narrative category (*Races & Time*, *Line / Bar / Pie*, *Maps*, *Relationships*, *Hierarchies*).
   - Hero spotlight features the animated **East Asian Professional Go Champions (1980–2026)** Bar Chart Race.
   - Clicking a card opens the full-stage viewer (`/v/:slug`) with playback controls (play/pause, timeline scrubber, speed `0.5x–4x`, loop), hover tooltips, source attribution, and a prominent **"Remix with Your Data"** action.
2. **Choose a Template (`/templates`):**
   - Flourish-inspired gallery grouped by storytelling goal, displaying live previews and sample datasets for all Flagship 6 templates and their variants.
3. **Create & Customize in Studio (`/studio/:templateSlug` & `/studio/remix/:vizSlug`):**
   - **Top Bar:** Brand mark, editable chart title, **Preview ↔ Data** view toggle, instant **Template Switcher** (preserving loaded data across compatible templates), **Aspect Ratio** selector (`16:9`, `1:1`, `9:16`, `Responsive`), and **Export** button.
   - **Preview Stage:** Live `60 FPS` Canvas visualization, interactive hover tooltips, playback bar for animated templates, and optional watermark/source footer.
   - **Data Stage:** Fast virtualized spreadsheet grid supporting drag-and-drop upload (`.csv`, `.tsv`, `.json`, `.xlsx`), clipboard paste from Excel/Google Sheets, inline cell editing, and a **Column Binding Bar** mapping spreadsheet columns to template visual slots (*Entity, Time, Value, Group, Size, Region, Image/Flag*).
   - **Right Inspector:** Collapsible style accordion auto-generated from the active template's `configSchema` (Palette & Theme, Typography, Layout & Margins, Labels & Formatting, Animation & Timing, Header & Source Footer).
4. **Export (`ExportModal`):**
   - **PNG:** `1x`, `2x`, or `3x` high-DPI static image (solid or transparent background).
   - **SVG:** Clean scalable vector export for print, academic papers, and design tools.
   - **MP4 (`H.264`):** Deterministic `30 FPS` or `60 FPS` (`720p` or `1080p`) video encoded in-browser via WebCodecs + `mp4-muxer` (with automatic `MediaRecorder` WebM fallback + UI badge on browsers without WebCodecs).
   - **GIF:** Deterministic `12–20 FPS` animated GIF encoded in a Web Worker via `gifenc`, with progress indicator and cancel button.

### 2.2 Non-Functional Requirements
- **Free & Lightweight:** Zero per-export server CPU cost (all exports run client-side). Default Docker deployment runs as a single lightweight container with an embedded SQLite3 database file.
- **Privacy-First for Guests:** Anonymous users dragging files up to `10 MB` parse and render entirely inside a browser Web Worker by default—raw files never leave the user's machine unless explicitly submitted to a backend parsing/storage endpoint.
- **Accessibility:** Keyboard-accessible controls, colorblind-safe default palettes (*Okabe-Ito*, *Viridis*, *Editorial*, *Old Gold & Navy*), and automatic ARIA chart summaries.
- **Database Portability:** Runs out of the box on **SQLite3**, switches cleanly via `DATABASE_URL` to **PostgreSQL** (with optional PostGIS readiness) or **MariaDB** without schema rewrites.

---

## 3. System Architecture & Repository Layout

### 3.1 High-Level Architecture
In production Docker deployment, **FastAPI** serves both the `/api/v1/*` REST API and the compiled **React + TypeScript (Vite)** static frontend bundle on a single port (`8000`), avoiding CORS complexity and keeping the deployment to one container. During local development, Vite (`:5173`) proxies `/api` requests to FastAPI (`:8000`).

```
Browser (React + TypeScript + Vite)
 ├── Showcase Gallery & Template Picker
 ├── Studio Workspace (Preview Canvas + Data Grid + Schema Inspector)
 ├── Frame-Driven Template Engine (D3 math + Canvas 2D + SVG serializer)
 ├── Local Data Worker (CSV/TSV/JSON/XLSX parse, Wide/Long detection)
 └── Client Export Pipeline (PNG / SVG / WebCodecs MP4 / Worker GIF)
           │
           │ HTTPS / REST (/api/v1/*)
           ▼
Backend Container (Python 3.12 + FastAPI + Uvicorn)
 ├── API Routers (templates, showcases, datasets, events, health)
 ├── Dataset Service (10 MB / 50 MB validation, CSV/XLSX parser, disk store)
 ├── SQLAlchemy 2.0 + Alembic (portable ORM)
 └── Static Frontend Assets + Geo/TopoJSON Assets
           │
           ├── Metadata & Logs ──► SQLite3 (default) | PostgreSQL (+PostGIS) | MariaDB
           └── Dataset Files   ──► Persistent Volume (DATA_DIR/datasets/)
```

### 3.2 Repository Structure
```text
lumena/
├── AGENTS.md                        # Repo engineering rules & agent guide (added at setup)
├── docker-compose.yml               # Default single-container SQLite3 setup
├── docker-compose.postgres.yml      # Optional PostgreSQL + PostGIS override
├── docker-compose.mariadb.yml       # Optional MariaDB override
├── Dockerfile                       # Multi-stage build (Node Vite build -> Python slim runtime)
├── .env.example                     # DATABASE_URL, DATA_DIR, MAX_GUEST_UPLOAD_MB, etc.
├── backend/
│   ├── pyproject.toml
│   ├── alembic.ini
│   ├── alembic/                     # Database migrations (portable across SQLite/Postgres/MariaDB)
│   ├── app/
│   │   ├── main.py                  # FastAPI app factory, lifespan seed, static mount
│   │   ├── config.py                # Pydantic settings (DATABASE_URL, upload limits, brand)
│   │   ├── db/
│   │   │   ├── session.py           # Engine & session factory (SQLite WAL / Postgres / MariaDB)
│   │   │   └── models.py            # Portable SQLAlchemy 2.0 models
│   │   ├── schemas/                 # Pydantic request/response DTOs
│   │   ├── routers/                 # health, templates, showcases, datasets, events
│   │   └── services/                # dataset parser/validator, seed loader, visit logger
│   ├── seeds/                       # Curated showcase datasets (CSV/JSON) & metadata manifest
│   └── tests/                       # pytest + httpx test suite
├── frontend/
│   ├── package.json
│   ├── vite.config.ts
│   ├── public/
│   │   └── geo/                     # Natural Earth world-110m.topojson (~200 KB)
│   └── src/
│       ├── api/                     # Typed REST client
│       ├── types/                   # Shared DataTable, TemplateDefinition, Config schemas
│       ├── engine/
│       │   ├── registry.ts          # Central template registry & compatibility matcher
│       │   ├── data/                # Wide/Long normalizer, auto-mapper, Web Worker parser
│       │   ├── primitives/          # Header/footer, palettes, axes, interpolation, labels, tooltips
│       │   ├── export/              # PNG, SVG, WebCodecs MP4 (mp4-muxer), GIF worker (gifenc)
│       │   └── templates/
│       │       ├── bar-chart-race/
│       │       ├── line-chart-race/
│       │       ├── animated-bubble/
│       │       ├── choropleth-map/
│       │       ├── treemap-hierarchy/
│       │       └── ranked-bar/
│       ├── components/              # Gallery cards, Studio layout, DataGrid, Inspector, ExportModal
│       ├── pages/                   # ShowcaseHome, ShowcaseViewer, TemplatePicker, StudioPage
│       └── tests/                   # Vitest unit tests + Playwright E2E specs
└── docs/
    └── superpowers/
        ├── specs/                   # Design specifications
        └── plans/                   # Implementation plans
```

---

## 4. Database Schema, Storage & REST API

### 4.1 Portable SQLAlchemy 2.0 Schema
All core tables use strictly ANSI-portable SQLAlchemy types (`String`, `Integer`, `Text`, `Boolean`, `DateTime`, `JSON`) so SQLite3, PostgreSQL, and MariaDB execute identical migrations cleanly. Nullable Phase 2–3 fields are included now so future phases only add tables/routes rather than altering existing records.

1. **`templates`**
   - `id` (`Integer`, PK)
   - `slug` (`String(64)`, unique, indexed) — e.g., `bar-chart-race`
   - `name` (`String(120)`)
   - `category` (`String(64)`) — `races`, `line-bar-pie`, `maps`, `relationships`, `hierarchies`
   - `description` (`Text`)
   - `supports_animation` (`Boolean`)
   - `variants_json` (`JSON`) — list of supported mode variants (e.g., `["bar", "column", "stacked", "donut"]`)
   - `default_config_json` (`JSON`)
   - `enabled` (`Boolean`, default `True`) — Phase 3 Admin toggle
   - `sort_order` (`Integer`, default `0`)
   - `created_at` / `updated_at` (`DateTime`)

2. **`datasets`**
   - `id` (`String(36)`, UUID PK)
   - `slug` (`String(120)`, unique, nullable) — populated for curated datasets
   - `title` (`String(200)`)
   - `description` (`Text`, nullable)
   - `source_name` (`String(160)`, nullable) — e.g., `"Wikipedia / Go4Go"`, `"WHO"`, `"Worldometers"`
   - `source_url` (`String(500)`, nullable)
   - `file_path` (`String(500)`) — relative path under `DATA_DIR/datasets/`
   - `file_format` (`String(16)`) — `csv`, `tsv`, `json`, `xlsx`
   - `byte_size` (`Integer`)
   - `row_count` (`Integer`)
   - `column_summary_json` (`JSON`) — inferred column names, types (`string | number | date`), sample values
   - `visibility` (`String(24)`, default `"curated"`) — `curated` | `ephemeral` | `private` | `public`
   - `owner_id` (`String(36)`, nullable, indexed) — Phase 2 user FK hook
   - `created_at` (`DateTime`)

3. **`visualizations`**
   - `id` (`String(36)`, UUID PK)
   - `slug` (`String(120)`, unique, indexed) — e.g., `east-asian-go-champions-1980-2026`
   - `title` (`String(200)`)
   - `subtitle` (`String(300)`, nullable)
   - `template_slug` (`String(64)`, FK → `templates.slug`)
   - `dataset_id` (`String(36)`, FK → `datasets.id`)
   - `column_mapping_json` (`JSON`)
   - `config_json` (`JSON`)
   - `thumbnail_path` (`String(500)`, nullable)
   - `is_curated` (`Boolean`, default `True`)
   - `is_featured` (`Boolean`, default `False`)
   - `view_count` (`Integer`, default `0`)
   - `owner_id` (`String(36)`, nullable, indexed) — Phase 2 user FK hook
   - `created_at` / `updated_at` (`DateTime`)

4. **`visit_logs`**
   - `id` (`Integer`, PK, autoincrement)
   - `event_type` (`String(32)`) — `page_view` | `showcase_view` | `studio_open` | `export_completed`
   - `path` (`String(300)`)
   - `viz_slug` (`String(120)`, nullable, indexed)
   - `template_slug` (`String(64)`, nullable)
   - `referrer` (`String(500)`, nullable)
   - `session_hash` (`String(64)`, nullable) — daily-salted non-reversible hash (no raw IP storage)
   - `created_at` (`DateTime`, indexed)

### 4.2 Filesystem Storage & Geospatial Readiness
- Curated and uploaded datasets are stored as files under `DATA_DIR/datasets/` rather than relational BLOBs, keeping SQLite files compact and fast. On first startup, the idempotent seed loader copies bundled showcase files from `backend/seeds/datasets/` into `DATA_DIR/datasets/curated/` so an empty mounted volume works out of the box.
- Standard world/country choropleth maps use a bundled Natural Earth TopoJSON file (`world-110m.topojson`, ~200 KB) rendered in the browser via `d3-geo` + `topojson-client`, so maps work identically on SQLite3, PostgreSQL, and MariaDB.
- When `DATABASE_URL` points to PostgreSQL with PostGIS enabled in future phases, spatial tables can be added in dedicated Postgres-only migrations without affecting core tables.

### 4.3 REST API Contract (`/api/v1`)
| Method & Path | Purpose |
|---|---|
| `GET /api/v1/health` | Liveness check returning DB dialect (`sqlite` / `postgresql` / `mariadb`), app version, and upload limits. |
| `GET /api/v1/templates` | List enabled templates with categories, variants, and default configs. |
| `GET /api/v1/showcases` | List curated visualizations (optional `?category=` and `?featured=true` filters). |
| `GET /api/v1/showcases/{slug}` | Fetch full showcase payload (`visualization` + `dataset` metadata + `template` info) and increment `view_count`. |
| `GET /api/v1/datasets/{id}/data` | Stream normalized tabular JSON (`columns`, `rows`) for a curated or persisted dataset. |
| `POST /api/v1/datasets/parse` | Optional backend parser for uploaded `.csv`/`.tsv`/`.json`/`.xlsx` files enforcing streaming byte ceiling (`MAX_GUEST_UPLOAD_MB=10`, `MAX_USER_UPLOAD_MB=50` when authenticated in Phase 2); returns normalized `DataTable` JSON. |
| `POST /api/v1/events/visit` | Record anonymized showcase view / studio open / export event into `visit_logs`. |

---

## 5. Modular Template Engine & Flagship 6 Templates

### 5.1 Core TypeScript Contract (`TemplateDefinition`)
Every template is an isolated plugin registered in `frontend/src/engine/registry.ts`:

```ts
export interface DataTable {
  columns: ColumnMeta[];
  rows: Record<string, string | number | null>[];
  detectedShape: 'long' | 'wide';
}

export interface TemplateDefinition<TPrepared = unknown, TConfig = Record<string, unknown>> {
  slug: string;
  name: string;
  category: 'races' | 'line-bar-pie' | 'maps' | 'relationships' | 'hierarchies';
  supportsAnimation: boolean;
  variants: { id: string; label: string }[];
  dataSchema: DataSlotSchema[];      // Required & optional column bindings + auto-map heuristics
  configSchema: ConfigSectionSchema[]; // Drives Right Inspector UI & Phase 4 AI tool schema
  defaultConfig: TConfig;

  autoMapColumns(table: DataTable): ColumnMapping;
  prepareData(table: DataTable, mapping: ColumnMapping, config: TConfig): TPrepared;
  renderFrame(
    ctx: CanvasRenderingContext2D,
    prepared: TPrepared,
    config: TConfig,
    t: number,                       // Deterministic timeline progress in [0, 1]
    viewport: Viewport
  ): void;
  renderSvg(prepared: TPrepared, config: TConfig, t: number, viewport: Viewport): string;
  hitTest(x: number, y: number, prepared: TPrepared, config: TConfig, t: number, viewport: Viewport): HitResult | null;
}
```

### 5.2 Shared Primitives (`frontend/src/engine/primitives/`)
- **Editorial Frame:** Consistent title, subtitle, divider accent, legend placement, source attribution line, and optional toggleable *"Made with Lumena"* footer.
- **Curated Palettes:** *Editorial Classic*, *Old Gold & Navy* (subtle Georgia Tech homage), *Okabe-Ito* (colorblind-safe), *Viridis*, *Warm Sunset*, and *Midnight Dark* theme mode.
- **Interpolation & Motion:** Cubic ease-in-out rank interpolation for overtaking bars/points, tabular-nums value formatting (`1.2M`, `42.5%`, custom prefix/suffix), and non-overlapping label placement.
- **Playback Controller:** Unified `requestAnimationFrame` driver controlling normalized `t ∈ [0, 1]`, play/pause, scrubbing bar, playback speed (`0.5x`, `1x`, `2x`, `4x`), loop toggle, and pause-on-end hold.

### 5.3 Flagship 6 Templates & Seeded Curated Showcases
On first startup, the backend seeds all 6 templates and 6 curated showcases (bundled as clean local CSV/JSON files in `backend/seeds/` with explicit source citations):

| # | Template Slug | Variants | Animation | Launch Curated Showcase |
|---|---|---|---|---|
| 1 | `bar-chart-race` | Horizontal Race, Ranked Snapshot | Animated (`t ∈ [0, 1]`) | **East Asian Professional Go Champions (1980–2026)** — Cumulative major international titles across South Korea, China, Japan, and Taiwan (featured hero showcase). |
| 2 | `line-chart-race` | Animated Race, Multi-Line, Area | Animated + Static | **Global COVID-19 Waves & Vaccination Milestones (2020–2023)** — Regional case/vaccination trajectory honoring the 2019–2022 era (WHO-sourced curated dataset). |
| 3 | `animated-bubble` | Gapminder Time Bubble, Static Scatter | Animated + Static | **Health vs. Wealth Across Nations (1960–2025)** — Life expectancy vs. GDP per capita sized by population (World Bank / WHO-inspired curated dataset). |
| 4 | `choropleth-map` | World Natural Earth, Time-Slider Choropleth | Static + Animated Time | **Global Renewable Electricity Share by Country** — Interactive pan/zoom choropleth with sequential color ramp and ISO-3 matching. |
| 5 | `treemap-hierarchy` | Squarified Treemap, Packed Circles | Static + Interactive | **World GDP by Region & Country** — Proportional nested hierarchy with group headers and hover share breakdown. |
| 6 | `ranked-bar` | Horizontal Bar, Vertical Column, Stacked Bar, Donut/Pie | Static + Entry Animation | **All-Time Summer Olympic Medal Leaders** — Clean comparison with direct value labels, grouping, and highlight callouts. |

### 5.4 Instant Template Switching
When a user switches templates inside Studio (e.g., `bar-chart-race` → `line-chart-race` → `ranked-bar`), Lumena keeps the active `DataTable` in memory, runs the target template's `autoMapColumns(table)`, preserves shared header/theme settings (`title`, `subtitle`, `palette`, `themeMode`), and re-renders immediately.

---

## 6. Data Pipeline & Client-Side Export Details

### 6.1 Wide & Long Format Auto-Detection
Many real-world datasets (especially Flourish-style Bar Chart Races) arrive in **Wide format** (`Player, Country, 1980, 1981, ..., 2026`), while analytical exports often arrive in **Long/Tidy format** (`Player, Year, Titles, Country`).
- The local Data Worker inspects column headers: if ≥3 consecutive or majority headers parse as years/dates/ordered periods with numeric values underneath, it classifies the table as **`wide`** and offers a one-click normalized view (`entity`, `group`, `time`, `value`) internally while preserving the user's editable spreadsheet view in the Data Grid.
- Empty or non-numeric cells in time-series data are handled explicitly via configurable behavior (`interpolate`, `carry-forward`, or `treat-as-zero`, defaulting to `carry-forward` for cumulative races and `interpolate` for continuous metrics).

### 6.2 Client-Side Export Pipeline
All export flows use an offscreen `<canvas>` (or SVG generator) driven deterministically by `renderFrame(ctx, prepared, config, t, exportViewport)` so UI state never flickers during export:

| Format | Pipeline | Options |
|---|---|---|
| **PNG** | Offscreen Canvas at current `t` → `canvas.toBlob('image/png')` | `1x`, `2x`, `3x` scale; solid or transparent background |
| **SVG** | `template.renderSvg(...)` → Blob download | Exact viewport aspect ratio, embedded clean typography styles |
| **MP4 (`H.264`)** | Step `t = frame / (totalFrames - 1)` → WebCodecs `VideoEncoder` (`avc1.42001f` / `avc1.640028`) → `mp4-muxer` → `.mp4` Blob | `720p` (`1280×720`) or `1080p` (`1920×1080`), `30` or `60 FPS`, duration override. Falls back automatically to `MediaRecorder` (`video/webm`) when `VideoEncoder` is unavailable. |
| **GIF** | Step `t` → extract `ImageData` → Web Worker running `gifenc` palette quantization & LZW encoding → `.gif` Blob | `480p` or `720p` width, `12` or `15` or `20 FPS`, loop forever toggle, cancelable progress bar |

---

## 7. Error Handling, Guardrails & Privacy

- **Upload Limits:** Frontend checks `file.size <= 10 * 1024 * 1024` (guest limit) immediately before parsing with a clear message noting the upcoming 50 MB registered-user tier. Backend `/api/v1/datasets/parse` independently enforces streaming byte limits from `MAX_GUEST_UPLOAD_MB` (never trusting `Content-Length` alone).
- **Malformed Data Recovery:** Corrupt CSV rows, unmapped required columns, or zero numeric rows display a non-blocking banner over the stage with a *"Fix in Data Tab"* button rather than throwing uncaught exceptions.
- **Performance Guardrails:**
  - Data Grid uses row virtualization so 50,000+ rows scroll smoothly.
  - Race/Bar templates default to showing **Top 12–15** visible bars (configurable up to 30) even when a dataset has 200+ entities.
  - Heavy exports show live frame progress (`Rendering frame 142 / 360`) and a working **Cancel** button that immediately releases WebCodecs/Worker memory.
- **Security & Privacy:** No raw user IP addresses stored in `visit_logs`; strict filename sanitization & extension allowlist on backend uploads; SVG/text values properly escaped before SVG serialization to prevent XSS.

---

## 8. Docker & Multi-Database Deployment

### 8.1 Environment Configuration (`.env.example`)
```env
LUMENA_BRAND_NAME=Lumena
DATABASE_URL=sqlite+aiosqlite:///./lumena_data/lumena.db
# PostgreSQL (+ PostGIS): postgresql+asyncpg://lumena:lumena@postgres:5432/lumena
# MariaDB:                mysql+aiomysql://lumena:lumena@mariadb:3306/lumena
DATA_DIR=/app/lumena_data
MAX_GUEST_UPLOAD_MB=10
MAX_USER_UPLOAD_MB=50
```

### 8.2 Docker Compose Modes
- **Default Lightweight Mode (`docker compose up`):** Uses `docker-compose.yml` alone—starts only the single `lumena` container (Python 3.12 slim + prebuilt Vite bundle) mounting `./lumena_data:/app/lumena_data` for the SQLite3 file and dataset storage.
- **PostgreSQL + PostGIS Mode (`docker compose -f docker-compose.yml -f docker-compose.postgres.yml up`):** Adds `postgis/postgis:16-3.4` with healthcheck, named volume `lumena_pgdata`, and wires `DATABASE_URL` automatically into `lumena`.
- **MariaDB Mode (`docker compose -f docker-compose.yml -f docker-compose.mariadb.yml up`):** Adds `mariadb:11` with healthcheck, named volume `lumena_mariadb_data`, and wires `DATABASE_URL` automatically into `lumena`.

---

## 9. Testing & Verification Plan

1. **Backend (`pytest` + `httpx`):**
   - Health endpoint & Alembic migration round-trip on SQLite3.
   - Seed idempotency (restarting FastAPI does not duplicate curated showcases or templates).
   - Showcase & template listing/filtering/view-counter increment.
   - Dataset upload parser tests: valid CSV/TSV/JSON/XLSX, oversized (>10 MB) rejection (`413`), invalid format rejection (`400`), malformed CSV handling.
   - Anonymized `visit_logs` ingestion.
2. **Frontend Engine (`vitest`):**
   - Wide vs. Long auto-detection and missing-value interpolation (`carry-forward`, `interpolate`, `zero`).
   - Auto-column mapping across all 6 templates.
   - `prepareData()` edge cases (single row, ties in ranking, negative values, unknown ISO-3 country codes).
   - Deterministic `renderSvg()` output and `hitTest()` bounds accuracy at `t = 0`, `0.5`, and `1`.
3. **End-to-End (`Playwright`):**
   - Showcase Gallery loads hero Go Champions race and plays without console errors.
   - Clicking **Remix** opens Studio with data preloaded; switching to **Data** tab and editing a cell updates the canvas.
   - Uploading a custom CSV switches the chart cleanly; switching templates preserves the dataset.
   - Triggering PNG, SVG, and GIF exports produces valid non-empty downloaded blobs.
4. **Docker Verification:**
   - `docker compose build` succeeds cleanly.
   - `docker compose up` serves UI + seeded showcases on `http://localhost:8000` with SQLite3 persisted to volume.
   - `docker compose -f docker-compose.yml -f docker-compose.postgres.yml config` and `docker compose -f docker-compose.yml -f docker-compose.mariadb.yml config` validate cleanly.
