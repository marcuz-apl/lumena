# Lumena

> **Free, lightweight, open-to-the-world interactive & animated data storytelling.**  
> Created in tribute to the Georgia Tech **Master of Science in Data Analytics** journey (2019–2022).

Lumena lets anyone **explore** curated animated visualizations (starting with *East Asian Professional Go Champions 1980–2026*), **remix** them with their own CSV/TSV/JSON/XLSX datasets privately in the browser, and **export** high-resolution PNG, SVG, GIF, or MP4 files at zero server rendering cost.

---

## Features (Phase 1 — `v0.3.6`)

- **Curated Showcase Gallery (`/`, `/v/:slug`):** Category-filterable gallery featuring 6 live visualizations:
  1. *East Asian Professional Go Champions (1980–2026)* — Bar Chart Race *(Hero)*
  2. *Global COVID-19 Vaccination Milestones (2020–2023)* — Line Chart Race
  3. *Health vs. Wealth Across Nations (1960–2025)* — Animated Bubble Chart
  4. *Global Renewable Electricity Share by Country* — World Choropleth Map (Natural Earth TopoJSON)
  5. *World GDP by Region & Country* — Treemap & Packed Circles
  6. *All-Time Summer Olympic Medal Leaders* — Ranked Bar, Column, Stacked & Donut
- **Template Picker (`/templates`):** Browse all 6 modular `TemplateDefinition` plugins and variants.
- **Flourish-Style Data Studio (`/studio/:templateSlug`, `/studio/remix/:vizSlug`):**
  - Virtualized spreadsheet grid (`@tanstack/react-virtual`) with inline cell editing & paste from Excel/Google Sheets
  - Wide & Long format auto-detection + configurable missing-value filling (`carry-forward`, `interpolate`, `zero`)
  - Instant context-preserving template switcher & schema-driven Inspector panel
  - Colorblind-safe palettes (*Okabe-Ito*, *Viridis*) alongside *Editorial Classic*, *Old Gold & Navy*, and *Warm Sunset*
- **100% Client-Side Export Pipeline:**
  - **PNG** (`1x` / `2x` / `3x`, solid or transparent background)
  - **SVG** (clean scalable vector with XML escaping)
  - **MP4 (H.264)** via WebCodecs + `mp4-muxer` (automatic `MediaRecorder` WebM fallback)
  - **GIF** via Web Worker + `gifenc` with cancelable progress bar
- **Privacy-First by Default:** Guest files (`≤ 10 MB`) parse locally inside a browser Web Worker and never leave your machine. `visit_logs` store only daily-salted SHA-256 session hashes (zero raw IP addresses).
- **UI Polish:**
  - Icon-only **Theme Toggler** cycling `auto` (light 7am–7pm) → `light` → `dark`
  - Icon-only **Language Switcher** supporting **11 LTR locales:** `English`, `Français`, `Español`, `Deutsch`, `Русский`, `Português`, `Italiano`, `简体中文`, `繁體中文`, `日本語`, `한국어`
  - Read-only **Admin Overview Preview (`/admin`)** showing DB health, templates, showcase views, and anonymized visit logs

---

## Quick Start (Docker)

### Default Single-Container SQLite3 (Port `4050`)
```bash
docker compose up -d --build
```
Open **http://localhost:4050** (admin preview at **http://localhost:4050/admin**).  
Data persists under `./lumena_data/` (SQLite3 WAL DB + curated CSV files).

### Optional Database Overrides
```bash
# PostgreSQL + PostGIS
docker compose -f docker-compose.yml -f docker-compose.postgres.yml up -d

# MariaDB
docker compose -f docker-compose.yml -f docker-compose.mariadb.yml up -d
```

---

## Local Development

### Backend (`backend/`)
```powershell
uv sync --extra dev
uv run alembic upgrade head
uv run pytest -v
uv run uvicorn app.main:app --reload --port 4050
```

### Frontend (`frontend/`)
```powershell
npm install
npm run test          # Vitest (12 files, 58 tests)
npm run typecheck     # tsc --noEmit
npm run build         # Production Vite bundle -> frontend/dist
npm run dev           # Vite dev server on :5173 (proxies /api -> :4050)
npx playwright test   # End-to-end tests
```

---

## Roadmap

- **Phase 1 (Current):** Core platform, Showcase Gallery, Flagship 6 templates, BYO Data Studio, client-side exports, portable SQLite3 / PostgreSQL+PostGIS / MariaDB Docker setup.
- **Phase 2:** User accounts & auth, `50 MB` registered upload tier, saved/forked visualizations, shareable links & `<iframe>` embeds, Data Stories.
- **Phase 3:** Authenticated Admin Panel for template management, dataset importers, and user/quota administration.
- **Phase 4:** AI Workspace Assistant driven by template `dataSchema` / `configSchema`.

---

## Engineering Conventions

- **Default branch:** `master`
- **Versioning (`versioning-prefixed`):** Plain `m.n.p` root `VERSION` file + `.githooks/` (`git config core.hooksPath .githooks`).
  - Commit subjects are prefixed automatically with `v<m.n.p> ` (no build number, no `Alfazen-Build:` trailer).
  - Bump `VERSION` on `feat`/`fix` commits only (`n` and `p` are single-digit `0`–`9` with base-10 rollover: `0.1.9` → `0.2.0`, `0.9.9` → `1.0.0`).
- **Architecture & invariants:** See [AGENTS.md](AGENTS.md) and [docs/superpowers/specs/2026-12-29-lumena-phase1-design.md](docs/superpowers/specs/2026-12-29-lumena-phase1-design.md).

---

## License

[MIT](LICENSE) © 2026 marcuz-apl
