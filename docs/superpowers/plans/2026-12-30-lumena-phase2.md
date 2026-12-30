# Lumena Phase 2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement Lumena Phase 2 — local user accounts & HttpOnly session cookies, configurable storage/item quotas, saved & reference-forked visualizations, visibility controls & responsive `<iframe>` embeds, and snapshot-based multi-slide Data Stories.

**Architecture:** Additive evolution of the existing Phase 1 FastAPI + SQLAlchemy 2.0 + React/Vite single-container architecture on port `4050`. Four new ANSI-portable tables (`users`, `sessions`, `stories`, `story_slides`) and three additive columns on `visualizations` (`visibility`, `forked_from_id`, `allow_embed`) power new REST routers (`/auth`, `/datasets/upload`, `/visualizations`, `/stories`, `/embed`) and frontend routes (`/login`, `/register`, `/library`, `/stories/:slug`, `/stories/:slug/edit`, `/embed/:slug`, `/embed/story/:slug`).

**Tech Stack:** Python 3.12+, FastAPI, SQLAlchemy 2.0 (async), Alembic, stdlib `hashlib.scrypt`/`secrets`/`hmac`, SQLite3 (PostgreSQL/MariaDB portable), React 19, TypeScript, Vite, React Router, Vitest, pytest + httpx.

**Spec:** [docs/superpowers/specs/2026-12-30-lumena-phase2-design.md](../specs/2026-12-30-lumena-phase2-design.md)

## Global Constraints
- Default Git branch is `master`. Commit prefixing uses `versioning-prefixed` (`VERSION` file bumped on `feat`/`fix` commits only; unchanged on `docs`/`test`/`refactor`/`chore`).
- Zero new backend dependencies for auth/crypto (use Python stdlib `hashlib.scrypt`, `secrets`, `hmac`, `base64`).
- Strictly ANSI-portable SQLAlchemy 2.0 column types with explicit `String(N)` lengths (no `JSONB`, native `UUID`, `ARRAY`, or `ENUM`).
- Never store raw session tokens in the database (store SHA-256 hex digest only) and never persist raw client IP addresses in `visit_logs`.
- Unauthorized requests to `private` visualizations or stories must return `404` (not `403`).
- Default quotas: `MAX_GUEST_UPLOAD_MB=10`, `MAX_USER_UPLOAD_MB=50`, `MAX_USER_STORAGE_MB=250`, `MAX_USER_VISUALIZATIONS=100`, `MAX_USER_STORIES=50`.
- Validate all resolved dataset file paths against `DATA_DIR` before reading or unlinking.
- Render Data Story `headline` and `caption` as plain text (no `dangerouslySetInnerHTML`); SVG output continues using `escapeXml()`.

---

### File Structure Map

**Backend (`backend/`):**
- Modify: `app/config.py` — add Phase 2 settings (`session_ttl_days`, `cookie_secure`, `max_user_storage_mb`, `max_user_visualizations`, `max_user_stories`, `embed_frame_ancestors`)
- Modify: `app/db/models.py` — add `User`, `Session`, `Story`, `StorySlide`; add `visibility`, `forked_from_id`, `allow_embed` on `Visualization`
- Create: `alembic/versions/0002_phase2_accounts_stories.py` — portable migration
- Modify: `app/schemas/__init__.py` — add Pydantic DTOs for auth, quota, visualizations, fork, stories, slides, embed
- Create: `app/services/auth_service.py` — `scrypt` hashing, SHA-256 session tokens, `get_optional_user`, `require_user`, cookie helpers
- Create: `app/services/quota_service.py` — `get_quota_summary`, `check_storage_quota`, `check_viz_quota`, `check_story_quota`
- Create: `app/services/slug_service.py` — `make_unique_slug(title)`
- Create: `app/routers/auth.py` — `/api/v1/auth/*`
- Modify: `app/routers/datasets.py` — `POST /datasets/upload`, `GET /datasets/mine`, `DELETE /datasets/{id}`, authenticated `50 MB` limit on `/datasets/parse`, visibility check on `/datasets/{id}/data`
- Create: `app/routers/visualizations.py` — `/api/v1/visualizations/*` (CRUD + reference-on-fork)
- Create: `app/routers/stories.py` — `/api/v1/stories/*` (CRUD + atomic `PUT /stories/{slug}/slides`)
- Create: `app/routers/embed.py` — `/api/v1/embed/{slug}` and `/api/v1/embed/story/{slug}`
- Modify: `app/main.py` — include new routers + frame-headers middleware (`X-Frame-Options: SAMEORIGIN` vs `CSP: frame-ancestors`)
- Tests: `tests/test_phase2_schema.py`, `tests/test_auth.py`, `tests/test_quotas_datasets.py`, `tests/test_visualizations_fork.py`, `tests/test_stories_embed.py`

**Frontend (`frontend/`):**
- Modify: `src/types/api.ts` — add Phase 2 interfaces
- Modify: `src/api/client.ts` — add `credentials: 'same-origin'` and Phase 2 API methods
- Create: `src/contexts/AuthContext.tsx` — session hydration & auth actions
- Create: `src/components/EmbedLayout.tsx` — chromeless embed wrapper
- Create: `src/components/ShareEmbedModal.tsx` — visibility toggle, share URL copy, responsive `<iframe>` snippet builder
- Modify: `src/components/Navbar.tsx` — Sign in / My Library / user menu
- Create: `src/pages/AuthPage.tsx` — `/login` and `/register`
- Create: `src/pages/LibraryPage.tsx` — `/library` with quota meter and tabs
- Create: `src/pages/StoryViewerPage.tsx` — `/stories/:slug`
- Create: `src/pages/StoryEditorPage.tsx` — `/stories/:slug/edit`
- Create: `src/pages/EmbedVizPage.tsx` — `/embed/:slug`
- Create: `src/pages/EmbedStoryPage.tsx` — `/embed/story/:slug`
- Modify: `src/pages/ShowcaseViewer.tsx` — load via `/api/v1/visualizations/{slug}`, add Fork / Share & Embed / `forkedFrom` badge
- Modify: `src/pages/StudioPage.tsx` & `src/components/studio/StudioTopBar.tsx` — add Save / Save As Copy with `dataDirty` dataset upload
- Modify: `src/App.tsx` — wrap with `AuthProvider` and register new routes
- Modify: `src/i18n/translations.ts` — add Phase 2 translation keys
- Tests: `src/tests/phase2-auth-library.test.tsx`, `src/tests/phase2-share-embed.test.tsx`, `src/tests/phase2-stories.test.tsx`

---

### Task 1: Config, Database Models & Alembic Migration `0002`

**Files:**
- Modify: `backend/app/config.py`
- Modify: `backend/app/db/models.py`
- Create: `backend/alembic/versions/0002_phase2_accounts_stories.py`
- Modify: `.env.example`
- Test: `backend/tests/test_phase2_schema.py`

**Interfaces:**
- Produces on `Settings`: `session_ttl_days: int`, `cookie_secure: bool`, `max_user_storage_mb: int`, `max_user_storage_bytes: int`, `max_user_visualizations: int`, `max_user_stories: int`, `embed_frame_ancestors: str`.
- Produces ORM classes: `User`, `Session`, `Story`, `StorySlide`, and updated `Visualization` with `visibility`, `forked_from_id`, `allow_embed`.

- [ ] **Step 1: Write failing schema & config test (`backend/tests/test_phase2_schema.py`)**
  - Verify new `Settings` defaults (`session_ttl_days == 30`, `cookie_secure is False`, `max_user_storage_mb == 250`, `max_user_visualizations == 100`, `max_user_stories == 50`, `embed_frame_ancestors == "*"`).
  - Run Alembic `upgrade head`, inspect SQLite tables (`users`, `sessions`, `stories`, `story_slides`) and `visualizations` columns (`visibility`, `forked_from_id`, `allow_embed`), then `downgrade -1` and re-`upgrade head`.
- [ ] **Step 2: Run pytest to verify failure**
  - Run: `cd backend; uv run pytest tests/test_phase2_schema.py -v`
- [ ] **Step 3: Implement `config.py`, `models.py`, `0002_phase2_accounts_stories.py`, and update `.env.example`**
  - Use `batch_alter_table` in Alembic for SQLite compatibility when adding columns/FKs to `visualizations`.
- [ ] **Step 4: Run pytest to verify pass**
  - Run: `cd backend; uv run pytest tests/test_phase2_schema.py -v`
- [ ] **Step 5: Commit**
  - Bump `VERSION` patch and commit `feat(db): add Phase 2 accounts, sessions, stories models and migration`.

---

### Task 2: Auth Service & `/api/v1/auth` Router

**Files:**
- Create: `backend/app/services/auth_service.py`
- Modify: `backend/app/schemas/__init__.py`
- Create: `backend/app/routers/auth.py`
- Modify: `backend/app/main.py` (register `auth.router`)
- Test: `backend/tests/test_auth.py`

**Interfaces:**
- Produces in `auth_service.py`:
  - `hash_password(password: str) -> str`
  - `verify_password(password: str, stored_hash: str) -> bool`
  - `hash_session_token(raw_token: str) -> str`
  - `create_session(db, user_id, ttl_days, user_agent) -> str` (returns raw token)
  - `set_session_cookie(response, raw_token, settings) -> None`
  - `clear_session_cookie(response) -> None`
  - `get_optional_user(request, db) -> User | None`
  - `require_user(user = Depends(get_optional_user)) -> User`
- Endpoints: `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `POST /api/v1/auth/logout`, `GET /api/v1/auth/me`.

- [ ] **Step 1: Write failing tests (`backend/tests/test_auth.py`)**
  - Test `scrypt` hash format, round-trip verify, wrong password rejection.
  - Test register sets HttpOnly `lumena_session` cookie, normalizes email lowercase, rejects duplicate email (`409`), rejects password < 8 chars (`422`).
  - Test DB `sessions.id` stores SHA-256 hash and NOT raw cookie value.
  - Test login success & invalid credentials (`401`).
  - Test `/auth/me` returns user + quota when signed in, `401` when guest.
  - Test expired session returns `401`.
  - Test logout removes session row and clears cookie.
- [ ] **Step 2: Run pytest to verify failure**
- [ ] **Step 3: Implement `quota_service.py` (minimal `get_quota_summary`), `auth_service.py`, schemas, `routers/auth.py`, register in `main.py`**
- [ ] **Step 4: Run pytest to verify pass**
- [ ] **Step 5: Commit**
  - Bump `VERSION` patch and commit `feat(auth): add scrypt local auth and HttpOnly session cookies`.

---

### Task 3: Quota Service & Authenticated Dataset Upload / Delete / Access Guard

**Files:**
- Create: `backend/app/services/quota_service.py`
- Modify: `backend/app/routers/datasets.py`
- Modify: `backend/app/schemas/__init__.py`
- Test: `backend/tests/test_quotas_datasets.py`

**Interfaces:**
- Produces in `quota_service.py`:
  - `get_quota_summary(db, user, settings) -> QuotaSummaryOut`
  - `ensure_storage_quota(db, user, settings, incoming_bytes) -> None` (raises `HTTPException(413)`)
  - `ensure_visualization_quota(db, user, settings) -> None` (raises `HTTPException(409)`)
  - `ensure_story_quota(db, user, settings) -> None` (raises `HTTPException(409)`)
- Endpoints in `datasets.py`:
  - `POST /api/v1/datasets/parse` — `max_guest_upload_bytes` for guest, `max_user_upload_bytes` for authenticated user.
  - `POST /api/v1/datasets/upload` — auth required; streaming save to `DATA_DIR/datasets/users/{user.id}/{dataset_id}.{ext}`; enforces file cap + total storage cap; increments `users.storage_used_bytes`.
  - `GET /api/v1/datasets/mine` — lists caller's datasets with `referenceCount`.
  - `DELETE /api/v1/datasets/{id}` — owner only; `409` if referenced by any visualization; safe path check before unlinking; decrements `storage_used_bytes`.
  - `GET /api/v1/datasets/{id}/data` — allows curated datasets, owner's datasets, or datasets referenced by a `public`/`unlisted` visualization (returns `404` otherwise).

- [ ] **Step 1: Write failing tests (`backend/tests/test_quotas_datasets.py`)**
  - Guest parse over limit returns `413`; auth upload persists file & updates `storageUsedBytes`; auth upload over storage quota returns `413` and removes partial file.
  - `GET /datasets/mine` returns `referenceCount`.
  - `DELETE /datasets/{id}` returns `409` while referenced, `200` once unreferenced and restores `storageUsedBytes`.
  - Private dataset access by another user returns `404`.
- [ ] **Step 2: Run pytest to verify failure**
- [ ] **Step 3: Implement `quota_service.py` and update `datasets.py`**
- [ ] **Step 4: Run pytest to verify pass**
- [ ] **Step 5: Commit**
  - Bump `VERSION` patch and commit `feat(datasets): add account storage quotas and authenticated dataset upload`.

---

### Task 4: Visualizations CRUD, Reference-on-Fork & Embed Headers

**Files:**
- Create: `backend/app/services/slug_service.py`
- Create: `backend/app/routers/visualizations.py`
- Modify: `backend/app/main.py` (register router + frame-headers middleware)
- Modify: `backend/app/schemas/__init__.py`
- Test: `backend/tests/test_visualizations_fork.py`

**Interfaces:**
- Produces `make_unique_slug(title: str) -> str` (slugified prefix + `-` + 8-hex random suffix).
- Produces `can_view_visualization(viz, user) -> bool` and `serialize_viz_detail(viz, user) -> VisualizationDetailOut` (reused by `embed.py` and `stories.py`).
- Endpoints:
  - `GET /api/v1/visualizations/mine`
  - `POST /api/v1/visualizations`
  - `GET /api/v1/visualizations/{slug}`
  - `PATCH /api/v1/visualizations/{slug}`
  - `DELETE /api/v1/visualizations/{slug}` (409 if used in `story_slides`; nulls downstream `forked_from_id`)
  - `POST /api/v1/visualizations/{slug}/fork` (reference-on-fork: zero extra `storage_used_bytes`)
- Middleware: `X-Frame-Options: SAMEORIGIN` on non-embed paths; omit `X-Frame-Options` + set `Content-Security-Policy: frame-ancestors {settings.embed_frame_ancestors}` on `/embed` and `/embed/*`.

- [ ] **Step 1: Write failing tests (`backend/tests/test_visualizations_fork.py`)**
  - Test create, list mine, patch visibility/config, delete.
  - Test visibility matrix: `private` returns `404` to guest/other user; `unlisted` and `public` readable.
  - Test reference-on-fork from curated showcase and from another user's `unlisted` viz (`forkedFrom` populated, forker `storageUsedBytes` unchanged).
  - Test fork source deletion nulls `forked_from_id`.
  - Test `MAX_USER_VISUALIZATIONS` quota enforcement (`409`).
  - Test security headers on `/` vs `/embed/test`.
- [ ] **Step 2: Run pytest to verify failure**
- [ ] **Step 3: Implement `slug_service.py`, `routers/visualizations.py`, schemas, and middleware in `main.py`**
- [ ] **Step 4: Run pytest to verify pass**
- [ ] **Step 5: Commit**
  - Bump `VERSION` patch and commit `feat(visualizations): add saved visualizations, reference-on-fork, and embed headers`.

---

### Task 5: Data Stories & Embed API

**Files:**
- Create: `backend/app/routers/stories.py`
- Create: `backend/app/routers/embed.py`
- Modify: `backend/app/main.py` (register `stories.router`, `embed.router`)
- Modify: `backend/app/schemas/__init__.py`
- Test: `backend/tests/test_stories_embed.py`

**Interfaces:**
- Endpoints in `stories.py`:
  - `GET /api/v1/stories/public`
  - `GET /api/v1/stories/mine`
  - `POST /api/v1/stories`
  - `GET /api/v1/stories/{slug}`
  - `PATCH /api/v1/stories/{slug}`
  - `DELETE /api/v1/stories/{slug}`
  - `PUT /api/v1/stories/{slug}/slides`
- Endpoints in `embed.py`:
  - `GET /api/v1/embed/{slug}`
  - `GET /api/v1/embed/story/{slug}`

- [ ] **Step 1: Write failing tests (`backend/tests/test_stories_embed.py`)**
  - Test story CRUD, `MAX_USER_STORIES` quota (`409`), atomic slide replace & ordering, `timelineT` clamped to `[0, 1]`.
  - Test cross-user private visualization rejected when saving slides (`404`).
  - Test story viewer returns placeholder (`visualization: None, inaccessible: True`) when a previously added slide's visualization later becomes `private`.
  - Test deleting a visualization referenced by a story slide returns `409`.
  - Test `/api/v1/embed/{slug}` and `/api/v1/embed/story/{slug}` return `404` when `private` or `allow_embed=False`, and `200` when `public`/`unlisted` with `allow_embed=True`.
- [ ] **Step 2: Run pytest to verify failure**
- [ ] **Step 3: Implement `routers/stories.py`, `routers/embed.py`, schemas, and wire in `main.py`**
- [ ] **Step 4: Run pytest to verify pass**
- [ ] **Step 5: Commit**
  - Bump `VERSION` patch and commit `feat(stories): add Data Stories CRUD, slides API, and embed endpoints`.

---

### Task 6: Frontend Types, API Client, `AuthContext`, `AuthPage` & Navbar

**Files:**
- Modify: `frontend/src/types/api.ts`
- Modify: `frontend/src/api/client.ts`
- Create: `frontend/src/contexts/AuthContext.tsx`
- Create: `frontend/src/pages/AuthPage.tsx`
- Modify: `frontend/src/components/Navbar.tsx`
- Modify: `frontend/src/i18n/translations.ts`
- Modify: `frontend/src/App.tsx` (wrap with `AuthProvider`, add `/login`, `/register`)
- Test: `frontend/src/tests/phase2-auth-library.test.tsx`

- [ ] **Step 1: Write failing Vitest tests for `AuthContext` & `AuthPage`**
- [ ] **Step 2: Run Vitest to verify failure**
- [ ] **Step 3: Implement types, client methods (with `credentials: 'same-origin'`), `AuthContext`, `AuthPage`, Navbar auth menu, and i18n keys**
- [ ] **Step 4: Run Vitest to verify pass**
- [ ] **Step 5: Commit**
  - Bump `VERSION` patch and commit `feat(ui): add frontend auth context, login/register pages, and navbar menu`.

---

### Task 7: `ShareEmbedModal`, `EmbedLayout`, `/embed/:slug` & `/embed/story/:slug`

**Files:**
- Create: `frontend/src/components/EmbedLayout.tsx`
- Create: `frontend/src/components/ShareEmbedModal.tsx`
- Create: `frontend/src/pages/EmbedVizPage.tsx`
- Create: `frontend/src/pages/EmbedStoryPage.tsx`
- Modify: `frontend/src/App.tsx` (render `/embed/*` outside Navbar/Footer)
- Test: `frontend/src/tests/phase2-share-embed.test.tsx`

- [ ] **Step 1: Write failing Vitest tests for `ShareEmbedModal` snippet generation & `EmbedVizPage` chromeless rendering**
- [ ] **Step 2: Run Vitest to verify failure**
- [ ] **Step 3: Implement `EmbedLayout`, `ShareEmbedModal`, `EmbedVizPage`, `EmbedStoryPage`, and App routing split**
- [ ] **Step 4: Run Vitest to verify pass**
- [ ] **Step 5: Commit**
  - Bump `VERSION` patch and commit `feat(embed): add responsive iframe embed pages and share modal`.

---

### Task 8: My Library Page (`/library`) with Quota Meter & CRUD

**Files:**
- Create: `frontend/src/pages/LibraryPage.tsx`
- Modify: `frontend/src/App.tsx` (add `/library` route)
- Test: `frontend/src/tests/phase2-auth-library.test.tsx` (extend with Library tests)

- [ ] **Step 1: Write failing Vitest tests for `LibraryPage` (quota bar percentages, tab switching, delete actions)**
- [ ] **Step 2: Run Vitest to verify failure**
- [ ] **Step 3: Implement `LibraryPage` (Visualizations, Data Stories, Datasets tabs, quota progress bars, create story button, delete with friendly error banner)**
- [ ] **Step 4: Run Vitest to verify pass**
- [ ] **Step 5: Commit**
  - Bump `VERSION` patch and commit `feat(library): add My Library dashboard with quota meter`.

---

### Task 9: `ShowcaseViewer` Fork/Share & `StudioPage` Save / Save As Copy

**Files:**
- Modify: `frontend/src/pages/ShowcaseViewer.tsx`
- Modify: `frontend/src/components/studio/StudioTopBar.tsx`
- Modify: `frontend/src/pages/StudioPage.tsx`
- Test: `frontend/src/tests/phase2-share-embed.test.tsx` (extend)

- [ ] **Step 1: Write failing tests for `ShowcaseViewer` Fork/Share/attribution and `StudioPage` save flow (`dataDirty=false` reuses `datasetId`; `dataDirty=true` uploads CSV first)**
- [ ] **Step 2: Run Vitest to verify failure**
- [ ] **Step 3: Implement `ShowcaseViewer` updates and `StudioPage` + `StudioTopBar` Save / Save As Copy**
- [ ] **Step 4: Run Vitest to verify pass**
- [ ] **Step 5: Commit**
  - Bump `VERSION` patch and commit `feat(studio): add save, fork, share, and attribution flows`.

---

### Task 10: Data Story Viewer (`/stories/:slug`) & Editor (`/stories/:slug/edit`)

**Files:**
- Create: `frontend/src/pages/StoryViewerPage.tsx`
- Create: `frontend/src/pages/StoryEditorPage.tsx`
- Modify: `frontend/src/App.tsx` (add `/stories/:slug` and `/stories/:slug/edit`)
- Test: `frontend/src/tests/phase2-stories.test.tsx`

- [ ] **Step 1: Write failing tests for `StoryViewerPage` (Prev/Next, dots, keyboard arrows, `#slide=N`, private slide notice) and `StoryEditorPage` (add/reorder/remove slides, save)**
- [ ] **Step 2: Run Vitest to verify failure**
- [ ] **Step 3: Implement `StoryViewerPage` and `StoryEditorPage`**
- [ ] **Step 4: Run Vitest to verify pass**
- [ ] **Step 5: Commit**
  - Bump `VERSION` patch and commit `feat(stories): add Data Story viewer and slide editor`.

---

### Task 11: Full Verification Suite & Build Check

- [ ] Run backend tests: `cd backend; uv run pytest -v`
- [ ] Run Alembic round-trip check: `cd backend; uv run alembic upgrade head; uv run alembic downgrade -1; uv run alembic upgrade head`
- [ ] Run frontend tests, typecheck & production build: `cd frontend; npm run test; npm run typecheck; npm run build`
- [ ] Verify clean `git status` and all commits prefixed with `v<m.n.p>` on `master`.
