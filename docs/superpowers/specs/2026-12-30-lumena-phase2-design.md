# Lumena — Phase 2 Design Specification (Accounts, Quotas, Sharing, Embeds & Data Stories)

**Date:** 2026-12-30  
**Product Name:** Lumena  
**Baseline Version:** `v0.4.0` (`master`, port `4050`)  
**Status:** Draft for Final Review  
**Scope:** Phase 2 of 4 — Local User Accounts & Sessions, Account Quotas, Saved & Forked Visualizations, Shareable Links, Responsive `<iframe>` Embeds, and Snapshot-Based Data Stories.

---

## 1. Goals & Non-Goals

### Goals
1. **Zero-dependency local accounts:** Users can register, sign in, sign out, and manage their own work without external OAuth providers, SMTP servers, or Redis.
2. **Fair, configurable quotas:** Guest local/server parsing stays at `10 MB`; registered accounts get `50 MB` per uploaded file, `250 MB` total dataset storage, `100` saved visualizations, and `50` Data Stories (all configurable via `.env`).
3. **Save & Reference-on-Fork:** Registered users can save visualizations from Studio, fork any curated showcase or `public`/`unlisted` visualization without duplicating the underlying dataset file, and keep `forked_from_id` attribution.
4. **Visibility, Shareable Links & Embeds:** Every saved visualization and Data Story supports `private`, `unlisted`, and `public` visibility. `unlisted` and `public` items get shareable URLs and chromeless responsive `<iframe>` embeds (`/embed/:slug`, `/embed/story/:slug`) with a copy-embed modal.
5. **Snapshot-Based Data Stories:** Users can assemble ordered slide decks (`story_slides`) referencing curated or accessible visualizations, each with a `headline`, `caption`, pinned timeline `timeline_t`, `autoplay` toggle, and optional `config_overrides_json`.
6. **Full portability:** All migrations use strictly ANSI-portable SQLAlchemy 2.0 column types compatible with SQLite3 (default), PostgreSQL (+PostGIS), and MariaDB.

### Non-Goals (Deferred to Phases 3 & 4)
- Admin mutation UI for managing users, quotas, templates, or dataset curation (Phase 3; `users.role` is seeded/ready as `"user"` / `"admin"`).
- OAuth / SSO / mandatory email verification / password reset emails (future enhancement when SMTP/OAuth env vars exist).
- Freeform multi-chart WYSIWYG slide canvas builder.
- Conversational AI Workspace Assistant (Phase 4).

---

## 2. Architectural Approach

Phase 2 builds **additively** on the existing Phase 1 FastAPI + React SPA architecture on port `4050`:
- Adds 4 ANSI-portable tables (`users`, `sessions`, `stories`, `story_slides`) and 3 additive columns on `visualizations` (`visibility`, `forked_from_id`, `allow_embed`) via Alembic migration `0002_phase2_accounts_stories`.
- Adds focused backend modules: `services/auth_service.py`, `services/quota_service.py`, `routers/auth.py`, `routers/visualizations.py`, `routers/stories.py`, `routers/embed.py`.
- Preserves all existing Phase 1 endpoints (`/api/v1/showcases`, `/api/v1/templates`, `/api/v1/datasets/parse`, `/api/v1/events/visit`, `/api/v1/admin/overview`) and routes (`/`, `/v/:slug`, `/templates`, `/studio/:templateSlug`, `/studio/remix/:vizSlug`, `/admin`).
- Uses a chromeless `EmbedLayout` inside the same React bundle for `/embed/:slug` and `/embed/story/:slug`, with middleware setting appropriate `X-Frame-Options` / `Content-Security-Policy: frame-ancestors` headers by path.

---

## 3. Database Schema (ANSI-Portable SQLAlchemy 2.0)

All string columns declare explicit lengths `String(N)` for MariaDB compatibility. No dialect-specific types (`JSONB`, native `UUID`, `ARRAY`, `ENUM`) are used.

### 3.1 New Tables

1. **`users`**
   - `id` (`String(36)`, PK) — UUID v4 string
   - `email` (`String(255)`, unique, indexed, nullable=False) — stored lowercase & trimmed
   - `display_name` (`String(120)`, nullable=False)
   - `password_hash` (`String(255)`, nullable=False) — format: `scrypt$16384$8$1$<salt_b64>$<hash_b64>`
   - `role` (`String(24)`, default `"user"`, nullable=False) — `"user"` | `"admin"` (Phase 3 ready)
   - `is_active` (`Boolean`, default `True`, nullable=False)
   - `storage_used_bytes` (`Integer`, default `0`, nullable=False) — sum of `byte_size` for datasets where `owner_id = users.id`
   - `created_at` (`DateTime(timezone=True)`, default `utcnow`, nullable=False)
   - `updated_at` (`DateTime(timezone=True)`, default `utcnow`, onupdate `utcnow`, nullable=False)

2. **`sessions`**
   - `id` (`String(64)`, PK) — SHA-256 hex digest of the raw opaque session token (raw token is never stored in DB)
   - `user_id` (`String(36)`, FK → `users.id`, indexed, nullable=False)
   - `expires_at` (`DateTime(timezone=True)`, indexed, nullable=False)
   - `user_agent` (`String(300)`, nullable=True)
   - `created_at` (`DateTime(timezone=True)`, default `utcnow`, nullable=False)

3. **`stories`**
   - `id` (`String(36)`, PK) — UUID v4 string
   - `slug` (`String(120)`, unique, indexed, nullable=False)
   - `title` (`String(200)`, nullable=False)
   - `description` (`Text`, nullable=True)
   - `visibility` (`String(24)`, default `"private"`, nullable=False, indexed) — `"private"` | `"unlisted"` | `"public"`
   - `allow_embed` (`Boolean`, default `True`, nullable=False)
   - `owner_id` (`String(36)`, FK → `users.id`, indexed, nullable=False)
   - `view_count` (`Integer`, default `0`, nullable=False)
   - `created_at` (`DateTime(timezone=True)`, default `utcnow`, nullable=False)
   - `updated_at` (`DateTime(timezone=True)`, default `utcnow`, onupdate `utcnow`, nullable=False)

4. **`story_slides`**
   - `id` (`String(36)`, PK) — UUID v4 string
   - `story_id` (`String(36)`, FK → `stories.id`, indexed, nullable=False)
   - `visualization_id` (`String(36)`, FK → `visualizations.id`, indexed, nullable=False)
   - `sort_order` (`Integer`, default `0`, indexed, nullable=False)
   - `headline` (`String(200)`, nullable=False)
   - `caption` (`Text`, nullable=True)
   - `timeline_t` (`Float`, default `1.0`, nullable=False) — clamped to `[0.0, 1.0]`
   - `autoplay` (`Boolean`, default `False`, nullable=False)
   - `config_overrides_json` (`JSON`, default `{}`, nullable=False) — shallow overrides merged over visualization `config_json` at render time

### 3.2 Additive Columns on Existing Tables

- **`visualizations`**:
  - `visibility` (`String(24)`, default `"public"`, nullable=False, indexed) — existing curated rows backfill to `"public"`; new user-saved rows default to `"private"` unless specified.
  - `forked_from_id` (`String(36)`, FK → `visualizations.id`, nullable=True, indexed) — attribution link for reference-on-fork.
  - `allow_embed` (`Boolean`, default `True`, nullable=False) — owner can disable embedding independently of link visibility.

### 3.3 Reference-on-Fork & Dataset Deletion Semantics
- Forking a curated showcase or another user's `public`/`unlisted` visualization creates a new `Visualization` row pointing to the existing `dataset_id` with `forked_from_id = source.id` and `owner_id = current_user.id`. Zero bytes are copied and zero bytes are added to the forker's `storage_used_bytes`.
- When a user edits data in Studio or uploads a new file and saves, the frontend uploads the new dataset via `POST /api/v1/datasets/upload` (counted against the saver's quota) and points the visualization to the new `dataset_id`.
- `DELETE /api/v1/datasets/{id}` is allowed only when `dataset.owner_id == current_user.id` and zero `visualizations` reference `dataset.id`. Otherwise it returns `409 Conflict` listing how many visualizations still depend on it. On successful deletion, the file on disk is unlinked (after path-traversal validation against `DATA_DIR`) and `users.storage_used_bytes` is decremented transactionally.
- Deleting a `Visualization` referenced by `story_slides` returns `409 Conflict` unless it is removed from those slides first, preventing broken slides.
- Deleting a `Visualization` that others forked from (`other.forked_from_id == viz.id`) sets `other.forked_from_id = NULL` before deleting the row.

---

## 4. Security, Authentication & Quotas

### 4.1 Password Hashing & Session Cookies
- **Password hashing (`services/auth_service.py`):**
  - Python stdlib `hashlib.scrypt(password.encode("utf-8"), salt=salt, n=16384, r=8, p=1, dklen=32)`.
  - 16-byte random salt via `secrets.token_bytes(16)`.
  - Stored as `scrypt$16384$8$1$<salt_b64>$<hash_b64>`.
  - Verified with `hmac.compare_digest` (constant-time comparison).
  - Minimum password length: `8` characters (max `128` characters to guard against excessive hashing input).
- **Session management:**
  - On register/login, generate `raw_token = secrets.token_urlsafe(32)`, persist `session_id = hashlib.sha256(raw_token.encode("utf-8")).hexdigest()` in `sessions`.
  - Default session TTL: `SESSION_TTL_DAYS=30` (configurable).
  - Cookie name: `lumena_session`, flags: `httponly=True`, `samesite="lax"`, `path="/"`, `secure=cfg.cookie_secure` (default `False` for local HTTP on port `4050`, set `true` in HTTPS production deployments).
  - Expired sessions are rejected immediately on lookup and pruned opportunistically on login/logout.
- **Auth dependencies (`services/auth_service.py`):**
  - `get_optional_user`: returns `User | None` (never throws on missing/expired cookie).
  - `require_user`: returns `User` or raises `401 Unauthorized`.

### 4.2 Environment Configuration (`backend/app/config.py`)
Add to `Settings` and `.env.example`:
- `SESSION_TTL_DAYS: int = 30`
- `COOKIE_SECURE: bool = False`
- `MAX_USER_STORAGE_MB: int = 250`
- `MAX_USER_VISUALIZATIONS: int = 100`
- `MAX_USER_STORIES: int = 50`
- `EMBED_FRAME_ANCESTORS: str = "*"` (e.g. `"*"` or `"https://example.com 'self'"`)

### 4.3 Quota Enforcement (`services/quota_service.py`)
- Returns a structured `QuotaSummary`:
  ```json
  {
    "maxFileBytes": 52428800,
    "storageUsedBytes": 12450816,
    "maxStorageBytes": 262144000,
    "visualizationsUsed": 4,
    "maxVisualizations": 100,
    "storiesUsed": 1,
    "maxStories": 50
  }
  ```
- **Single-file upload ceiling:** Streaming chunk read enforces `MAX_GUEST_UPLOAD_MB` (`10 MB`) for guests on `/datasets/parse` and `MAX_USER_UPLOAD_MB` (`50 MB`) for authenticated users on `/datasets/parse` and `/datasets/upload`. Exceeding returns `413 Payload Too Large`.
- **Total storage ceiling:** `POST /datasets/upload` verifies `storage_used_bytes + incoming_bytes <= max_storage_bytes` both while streaming and before final commit. Exceeding removes the temp file and returns `413` with `detail` and current `quota`.
- **Count ceilings:** `POST /visualizations` and `/fork` check `visualizationsUsed < maxVisualizations`; `POST /stories` checks `storiesUsed < maxStories`. Exceeding returns `409 Conflict` with `detail` and current `quota`.

### 4.4 Embed Security Headers & Visibility Rules
- HTTP middleware adds `X-Frame-Options: SAMEORIGIN` on all standard routes.
- Requests matching `/embed` or `/embed/*` omit `X-Frame-Options` and emit `Content-Security-Policy: frame-ancestors {EMBED_FRAME_ANCESTORS}`.
- **Visibility matrix:**
  | Visibility | Owner | Signed-in Other User | Guest | `/embed/*` (when `allow_embed=True`) |
  |---|---|---|---|---|
  | `private` | Read / Edit / Delete | `404` | `404` | `404` |
  | `unlisted` | Read / Edit / Delete | Read / Fork | Read | Read |
  | `public` | Read / Edit / Delete | Read / Fork | Read | Read |

Returning `404` (rather than `403`) for unauthorized `private` resources avoids leaking slug existence.

### 4.5 Slug Generation & XSS Safety
- User visualization and story slugs are generated from a URL-safe slugified title plus an 8-character random hex suffix (e.g., `renewable-share-2025-a1b2c3d4`) to avoid collisions and prevent slug-squatting on curated names.
- All dynamic strings rendered inside SVG exports continue passing through `escapeXml()`, and Data Story `headline` / `caption` render as plain text (no `dangerouslySetInnerHTML`).

### 4.6 Privacy Invariant
- `visit_logs` continues using daily-salted non-reversible SHA-256 `session_hash`; raw client IP addresses are never persisted.

---

## 5. REST API Contract (`/api/v1`)

### 5.1 Auth (`/api/v1/auth`)
| Method & Path | Auth | Purpose |
|---|---|---|
| `POST /auth/register` | Public | Create user (`email`, `password`, `displayName`), create session cookie, return `{ user, quota }`. `409` if email exists. |
| `POST /auth/login` | Public | Verify credentials, create session cookie, return `{ user, quota }`. `401` on invalid credentials. |
| `POST /auth/logout` | Optional | Delete session row and clear `lumena_session` cookie. |
| `GET /auth/me` | Required | Return `{ user, quota }`. `401` if unauthenticated. |

### 5.2 Datasets (`/api/v1/datasets`)
| Method & Path | Auth | Purpose |
|---|---|---|
| `POST /datasets/parse` | Optional | Existing parser; now allows up to `50 MB` when authenticated (`10 MB` for guests). |
| `POST /datasets/upload` | Required | Streaming multipart upload; enforces `50 MB` file cap + `250 MB` storage quota; persists under `DATA_DIR/datasets/users/{user_id}/{id}.{ext}`; returns dataset metadata + normalized `DataTable` summary + updated `quota`. |
| `GET /datasets/mine` | Required | List datasets owned by current user with `referenceCount` (`int`). |
| `DELETE /datasets/{id}` | Required | Owner-only delete if `referenceCount == 0`; unlinks file safely and updates `storage_used_bytes`. `409` if still referenced. |
| `GET /datasets/{id}/data` | Visibility | Streams normalized tabular JSON for curated datasets or datasets referenced by an accessible visualization/story. |

### 5.3 Visualizations (`/api/v1/visualizations`)
| Method & Path | Auth | Purpose |
|---|---|---|
| `GET /visualizations/mine` | Required | List visualizations owned by current user (ordered by `updated_at DESC`). |
| `POST /visualizations` | Required | Save new visualization (`title`, `subtitle`, `templateSlug`, `datasetId`, `columnMapping`, `config`, `visibility`, `allowEmbed`). Verifies `datasetId` is curated or owned by current user. Enforces `MAX_USER_VISUALIZATIONS`. |
| `GET /visualizations/{slug}` | Visibility | Fetch full payload (visualization + dataset metadata + template info + `forkedFrom` summary + `isOwner` flag); increments `view_count` for non-owners. |
| `PATCH /visualizations/{slug}` | Required | Owner-only update of `title`, `subtitle`, `templateSlug`, `datasetId`, `columnMapping`, `config`, `visibility`, `allowEmbed`. |
| `DELETE /visualizations/{slug}` | Required | Owner-only delete (`409` if used in `story_slides`; nulls `forked_from_id` on downstream forks). |
| `POST /visualizations/{slug}/fork` | Required | Reference-on-fork from any curated, `public`, or `unlisted` visualization (or own). Enforces `MAX_USER_VISUALIZATIONS`. |

### 5.4 Data Stories (`/api/v1/stories`)
| Method & Path | Auth | Purpose |
|---|---|---|
| `GET /stories/public` | Public | List `public` stories (optional `?limit=`). |
| `GET /stories/mine` | Required | List stories owned by current user with `slideCount`. |
| `POST /stories` | Required | Create story (`title`, `description`, `visibility`, `allowEmbed`). Enforces `MAX_USER_STORIES`. |
| `GET /stories/{slug}` | Visibility | Fetch story + ordered `slides` (each hydrated with its accessible visualization payload). |
| `PATCH /stories/{slug}` | Required | Owner-only update of story metadata, `visibility`, `allowEmbed`. |
| `DELETE /stories/{slug}` | Required | Owner-only delete (cascades `story_slides`). |
| `PUT /stories/{slug}/slides` | Required | Owner-only atomic replace/reorder of slides list. Validates every `visualizationId` exists and is curated, `public`/`unlisted`, or owned by the caller. Clamps `timelineT` to `[0.0, 1.0]`. |

### 5.5 Embeds (`/api/v1/embed`)
| Method & Path | Auth | Purpose |
|---|---|---|
| `GET /embed/{slug}` | Public | Returns visualization payload for `public`/`unlisted` visualizations with `allow_embed=True` (`404` otherwise). Increments `view_count`. |
| `GET /embed/story/{slug}` | Public | Returns story + ordered slides payload for `public`/`unlisted` stories with `allow_embed=True` (`404` otherwise). Increments `view_count`. |

---

## 6. Frontend Architecture, Routes & UX

### 6.1 New Context & Shared Components
- **`AuthContext` (`frontend/src/contexts/AuthContext.tsx`):**
  - Hydrates session on mount via `GET /api/v1/auth/me` (treats `401` silently as guest).
  - Exposes `user`, `quota`, `loading`, `login()`, `register()`, `logout()`, `refreshMe()`.
- **`ShareEmbedModal` (`frontend/src/components/ShareEmbedModal.tsx`):**
  - For owners: visibility toggle (`private` / `unlisted` / `public`) and `allowEmbed` checkbox wired to `PATCH`.
  - Share link copy field (`/v/:slug` or `/stories/:slug`).
  - Responsive `<iframe>` snippet builder with toggles: aspect ratio (`16:9` / `4:3` / `1:1` / fixed height), `controls=0|1`, `watermark=0|1`, `autoplay=0|1`.
- **`EmbedLayout` (`frontend/src/components/EmbedLayout.tsx`):**
  - Minimal chromeless full-viewport container (no `Navbar` or `Footer`).
  - Displays subtle *"Powered by Lumena"* badge link when `watermark !== '0'`.
- **`Navbar` updates:**
  - When guest: shows **Sign in** link/button.
  - When authenticated: shows **My Library** link and user display name menu with **Sign out**.

### 6.2 Routes (`frontend/src/App.tsx`)
| Route | Component | Layout | Purpose |
|---|---|---|---|
| `/login` | `AuthPage` (login mode) | Standard | Email + password sign-in. |
| `/register` | `AuthPage` (register mode) | Standard | Account creation with display name. |
| `/library` | `LibraryPage` | Standard | Auth-guarded dashboard with **Quota Meter**, tabs for **Visualizations**, **Data Stories**, and **Datasets**. |
| `/stories/:slug` | `StoryViewerPage` | Standard | Interactive multi-slide reader (Prev/Next, progress dots, arrow keys, `#slide=N` deep link, Share & Embed). |
| `/stories/:slug/edit` | `StoryEditorPage` | Standard | Owner slide-deck builder: add/remove/reorder slides (Up/Down buttons), pick visualization, edit headline/caption, pinned `t` slider, autoplay toggle, visibility. |
| `/embed/:slug` | `EmbedVizPage` | Chromeless | Responsive single-visualization embed (`?controls=0&watermark=0&autoplay=1&t=0.5`). |
| `/embed/story/:slug` | `EmbedStoryPage` | Chromeless | Responsive multi-slide story embed (`?controls=0&watermark=0#slide=N`). |

### 6.3 Updates to Existing Pages
- **`ShowcaseViewer` (`/v/:slug`):**
  - Tries `GET /api/v1/visualizations/{slug}` (which covers both curated showcases and user `public`/`unlisted`/`private` visualizations) so every shareable link works under `/v/:slug`.
  - Displays **"Fork"** button (redirects to `/login` if guest; creates fork and opens Studio if signed in).
  - Displays **"Share & Embed"** button (copies share URL / iframe snippet; owners can also toggle visibility).
  - Displays **"Forked from \<title\>"** attribution link when `forkedFrom` is populated.
- **`StudioPage` & `StudioTopBar`:**
  - Adds **Save** button (creates or updates visualization in DB; redirects guest to `/login` with clear prompt) and **Save As Copy** when editing an existing saved visualization.
  - Tracks a `dataDirty` flag: if the user edited cells or uploaded a local file since loading, saving first uploads the serialized CSV via `POST /api/v1/datasets/upload` so edits are persisted cleanly. Otherwise it keeps the existing `datasetId` (zero quota wasted).
- **`i18n/translations.ts`:**
  - Add English & localized keys for auth, library, quotas, share/embed modal, and story viewer/editor.

---

## 7. Error Handling & Edge Cases

- **Unauthenticated user clicking Save / Fork / Create Story:** Navigates cleanly to `/login?next=<encoded_path>` and returns after sign-in.
- **Data Story slide pointing to a visualization that later becomes `private`:** When a non-owner views the story, that slide renders a clean placeholder notice (*"This slide's visualization is private"*) rather than crashing the story player.
- **Quota exceeded:** Shows inline non-blocking error banner with exact current usage vs. limit (e.g., `"Storage quota exceeded (248 / 250 MB). Delete unused datasets in My Library."`).
- **Missing or disabled `allow_embed`:** `/embed/:slug` displays a calm empty state (*"Embedding is disabled or this item is unavailable."*).
- **Empty Data Story:** `/stories/:slug` displays a friendly placeholder with an **Edit Slides** link for the owner.

---

## 8. Testing & Verification Plan (TDD)

1. **Backend (`pytest` + `httpx`):**
   - `scrypt` hashing & constant-time verification; invalid password rejection.
   - Register, duplicate email (`409`), login, bad credentials (`401`), `/auth/me`, logout & session invalidation, expired session rejection.
   - Session DB row stores only SHA-256 hash (raw cookie token never persisted).
   - Quotas: `10 MB` guest vs `50 MB` user file limit (`413`), `250 MB` storage cap (`413`), `100` viz cap (`409`), `50` story cap (`409`).
   - Reference-on-fork: zero `storage_used_bytes` charged to forker; `forked_from_id` set; dataset `DELETE` returns `409` while referenced; deleting fork source nulls downstream `forked_from_id`.
   - Visibility matrix for `private` / `unlisted` / `public` across `/visualizations/{slug}`, `/stories/{slug}`, `/embed/{slug}`, `/embed/story/{slug}` (unauthorized `private` returns `404`).
   - Security headers: `X-Frame-Options: SAMEORIGIN` on normal routes, omitted + `CSP: frame-ancestors` on `/embed/*`.
   - Story slides atomic `PUT /stories/{slug}/slides`, ordering, `timeline_t` clamping, cross-user private visualization rejection.
   - Alembic `0002_phase2_accounts_stories` upgrade & downgrade round-trip on SQLite3.
2. **Frontend (`vitest`):**
   - `AuthContext` hydration (guest vs authenticated) & logout.
   - `AuthPage` register/login validation and redirect to `?next=`.
   - `LibraryPage` quota meter math and tab switching.
   - `ShareEmbedModal` snippet generation across query params and visibility updates.
   - `StoryViewerPage` keyboard navigation, dot selection, `#slide=N` sync, private-slide fallback.
   - `EmbedVizPage` & `EmbedStoryPage` chromeless rendering and query params (`controls=0`, `watermark=0`).
   - `StudioPage` save flow (`dataDirty=false` reuses `datasetId`; `dataDirty=true` uploads dataset first).
3. **End-to-End (`Playwright`):**
   - Register → fork Go Champions showcase → edit title & save → verify in `/library` → set `unlisted` → open `/embed/:slug` as unauthenticated context → create 2-slide Data Story → step through slides in `/stories/:slug` and `/embed/story/:slug`.
4. **Build & Typecheck:**
   - `uv run pytest -v` (backend)
   - `npm run test`, `npm run typecheck`, `npm run build` (frontend)
