from pathlib import Path
import re
import uuid

from httpx import ASGITransport, AsyncClient
import pytest
from sqlalchemy import select

from app.config import Settings
from app.db.models import Dataset, Story, StorySlide, Template, User, Visualization
from app.main import create_app


def _make_settings(tmp_path: Path, name: str, **overrides) -> Settings:
    return Settings(
        database_url=f"sqlite+aiosqlite:///{(tmp_path / f'{name}.db').as_posix()}",
        data_dir=str(tmp_path / "data"),
        **overrides,
    )


async def _register(client: AsyncClient, email: str, display_name: str = "Tester") -> dict:
    resp = await client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": "supersecretpassword",
            "displayName": display_name,
        },
    )
    assert resp.status_code == 201, resp.text
    return resp.json()


async def _login(client: AsyncClient, email: str) -> dict:
    resp = await client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": "supersecretpassword"},
    )
    assert resp.status_code == 200, resp.text
    return resp.json()


async def _logout(client: AsyncClient) -> None:
    resp = await client.post("/api/v1/auth/logout")
    assert resp.status_code == 200, resp.text


async def _upload_csv(client: AsyncClient, filename: str = "data.csv") -> dict:
    content = b"entity,year,value\nAlpha,2024,10\nBeta,2024,20\n"
    resp = await client.post(
        "/api/v1/datasets/upload",
        files={"file": (filename, content, "text/csv")},
    )
    assert resp.status_code == 201, resp.text
    return resp.json()


async def _get_curated_showcase(client: AsyncClient) -> dict:
    resp = await client.get("/api/v1/showcases")
    assert resp.status_code == 200, resp.text
    items = resp.json()
    assert len(items) > 0
    return items[0]


def test_make_unique_slug_format():
    from app.services.slug_service import make_unique_slug

    slug1 = make_unique_slug("Hello World! 2025")
    slug2 = make_unique_slug("Hello World! 2025")
    assert re.fullmatch(r"hello-world-2025-[0-9a-f]{8}", slug1), f"Unexpected slug: {slug1}"
    assert re.fullmatch(r"hello-world-2025-[0-9a-f]{8}", slug2), f"Unexpected slug: {slug2}"
    assert slug1 != slug2

    # Edge case: symbols only
    fallback = make_unique_slug("!!!")
    assert re.fullmatch(r"[a-z0-9-]+-[0-9a-f]{8}", fallback), f"Unexpected fallback: {fallback}"


@pytest.mark.asyncio
async def test_create_list_mine_and_reject_foreign_dataset(tmp_path: Path):
    app = create_app(settings=_make_settings(tmp_path, "v1"))
    async with app.router.lifespan_context(app):
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            showcase = await _get_curated_showcase(client)

            # Guest cannot create or list mine
            unauth = await client.post(
                "/api/v1/visualizations",
                json={
                    "title": "Guest Viz",
                    "templateSlug": showcase["templateSlug"],
                    "datasetId": showcase["datasetId"],
                },
            )
            assert unauth.status_code == 401
            assert (await client.get("/api/v1/visualizations/mine")).status_code == 401

            # Register Alice, upload private dataset
            await _register(client, "alice@example.com", "Alice")
            alice_ds = (await _upload_csv(client, "alice.csv"))["dataset"]

            # Save viz with curated dataset (defaults: private, allowEmbed=True)
            c1 = await client.post(
                "/api/v1/visualizations",
                json={
                    "title": "Alice Curated Copy",
                    "subtitle": "From showcase",
                    "templateSlug": showcase["templateSlug"],
                    "datasetId": showcase["datasetId"],
                    "columnMapping": {"label": "entity"},
                    "config": {"palette": "okabe_ito"},
                },
            )
            assert c1.status_code == 201, c1.text
            d1 = c1.json()
            assert d1["isOwner"] is True
            assert d1["visualization"]["visibility"] == "private"
            assert d1["visualization"]["allowEmbed"] is True
            assert d1["visualization"]["isCurated"] is False
            assert d1["visualization"]["datasetId"] == showcase["datasetId"]

            # Save viz with Alice's own dataset
            c2 = await client.post(
                "/api/v1/visualizations",
                json={
                    "title": "Alice Own Data",
                    "templateSlug": showcase["templateSlug"],
                    "datasetId": alice_ds["id"],
                },
            )
            assert c2.status_code == 201, c2.text
            d2 = c2.json()

            # Update first viz so its updated_at is strictly newer than d2
            p = await client.patch(
                f"/api/v1/visualizations/{d1['visualization']['slug']}",
                json={"title": "Alice Curated Copy v2"},
            )
            assert p.status_code == 200, p.text

            mine = await client.get("/api/v1/visualizations/mine")
            assert mine.status_code == 200, mine.text
            mine_items = mine.json()
            assert len(mine_items) == 2
            assert mine_items[0]["slug"] == d1["visualization"]["slug"]
            assert mine_items[1]["slug"] == d2["visualization"]["slug"]

            # Register Bob and try to use Alice's private dataset -> 404
            await _logout(client)
            await _register(client, "bob@example.com", "Bob")
            bad_ds = await client.post(
                "/api/v1/visualizations",
                json={
                    "title": "Bob Steal Dataset",
                    "templateSlug": showcase["templateSlug"],
                    "datasetId": alice_ds["id"],
                },
            )
            assert bad_ds.status_code == 404


@pytest.mark.asyncio
async def test_visibility_matrix_and_patch(tmp_path: Path):
    app = create_app(settings=_make_settings(tmp_path, "v2"))
    async with app.router.lifespan_context(app):
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            showcase = await _get_curated_showcase(client)
            await _register(client, "alice@example.com", "Alice")

            created = await client.post(
                "/api/v1/visualizations",
                json={
                    "title": "Visibility Check",
                    "templateSlug": showcase["templateSlug"],
                    "datasetId": showcase["datasetId"],
                },
            )
            assert created.status_code == 201, created.text
            slug = created.json()["visualization"]["slug"]

            # Private: owner sees 200 with isOwner=True, viewCount NOT incremented
            owner_get = await client.get(f"/api/v1/visualizations/{slug}")
            assert owner_get.status_code == 200
            assert owner_get.json()["isOwner"] is True
            assert owner_get.json()["visualization"]["viewCount"] == 0

            # Private: guest gets 404
            await _logout(client)
            assert (await client.get(f"/api/v1/visualizations/{slug}")).status_code == 404

            # Private: other user gets 404 and cannot PATCH
            await _register(client, "bob@example.com", "Bob")
            assert (await client.get(f"/api/v1/visualizations/{slug}")).status_code == 404
            assert (
                await client.patch(
                    f"/api/v1/visualizations/{slug}",
                    json={"title": "Hacked"},
                )
            ).status_code == 404

            # Alice updates to unlisted
            await _logout(client)
            await _login(client, "alice@example.com")
            upd = await client.patch(
                f"/api/v1/visualizations/{slug}",
                json={
                    "title": "Now Unlisted",
                    "visibility": "unlisted",
                    "allowEmbed": False,
                    "config": {"showLegend": False},
                    "columnMapping": {"value": "val"},
                },
            )
            assert upd.status_code == 200, upd.text
            upd_viz = upd.json()["visualization"]
            assert upd_viz["title"] == "Now Unlisted"
            assert upd_viz["visibility"] == "unlisted"
            assert upd_viz["allowEmbed"] is False
            assert upd_viz["config"] == {"showLegend": False}
            assert upd_viz["columnMapping"] == {"value": "val"}

            # Owner viewing unlisted does NOT increment viewCount
            owner_unlisted = await client.get(f"/api/v1/visualizations/{slug}")
            assert owner_unlisted.status_code == 200
            assert owner_unlisted.json()["isOwner"] is True
            assert owner_unlisted.json()["visualization"]["viewCount"] == 0

            # Guest viewing unlisted gets 200, isOwner=False, viewCount increments
            await _logout(client)
            guest_unlisted = await client.get(f"/api/v1/visualizations/{slug}")
            assert guest_unlisted.status_code == 200
            assert guest_unlisted.json()["isOwner"] is False
            assert guest_unlisted.json()["visualization"]["viewCount"] == 1

            # Update to public; Bob views -> viewCount increments to 2
            await _login(client, "alice@example.com")
            assert (
                await client.patch(
                    f"/api/v1/visualizations/{slug}",
                    json={"visibility": "public"},
                )
            ).status_code == 200
            await _logout(client)
            await _login(client, "bob@example.com")
            bob_public = await client.get(f"/api/v1/visualizations/{slug}")
            assert bob_public.status_code == 200
            assert bob_public.json()["isOwner"] is False
            assert bob_public.json()["visualization"]["viewCount"] == 2


@pytest.mark.asyncio
async def test_fork_reference_semantics_and_delete_behavior(tmp_path: Path):
    app = create_app(settings=_make_settings(tmp_path, "v3"))
    async with app.router.lifespan_context(app):
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            showcase = await _get_curated_showcase(client)

            # Register Alice & fork curated showcase
            alice_auth = await _register(client, "alice@example.com", "Alice")
            alice_storage_before = alice_auth["user"]["storageUsedBytes"]

            fork_curated = await client.post(f"/api/v1/visualizations/{showcase['slug']}/fork")
            assert fork_curated.status_code == 201, fork_curated.text
            fork_data = fork_curated.json()
            assert fork_data["isOwner"] is True
            assert fork_data["visualization"]["datasetId"] == showcase["datasetId"]
            assert fork_data["forkedFrom"] == {
                "id": showcase["id"],
                "slug": showcase["slug"],
                "title": showcase["title"],
            }

            # Zero bytes charged to Alice
            me_alice = await client.get("/api/v1/auth/me")
            assert me_alice.json()["user"]["storageUsedBytes"] == alice_storage_before

            # Alice creates a private viz and a public viz
            priv = await client.post(
                "/api/v1/visualizations",
                json={
                    "title": "Alice Secret",
                    "templateSlug": showcase["templateSlug"],
                    "datasetId": showcase["datasetId"],
                    "visibility": "private",
                },
            )
            assert priv.status_code == 201
            priv_slug = priv.json()["visualization"]["slug"]

            pub = await client.post(
                "/api/v1/visualizations",
                json={
                    "title": "Alice Public Source",
                    "templateSlug": showcase["templateSlug"],
                    "datasetId": showcase["datasetId"],
                    "visibility": "public",
                },
            )
            assert pub.status_code == 201
            pub_id = pub.json()["visualization"]["id"]
            pub_slug = pub.json()["visualization"]["slug"]

            # Bob cannot fork Alice's private viz -> 404
            await _logout(client)
            await _register(client, "bob@example.com", "Bob")
            bad_fork = await client.post(f"/api/v1/visualizations/{priv_slug}/fork")
            assert bad_fork.status_code == 404

            # Bob can fork Alice's public viz (reference-on-fork, 0 bytes added)
            bob_fork = await client.post(f"/api/v1/visualizations/{pub_slug}/fork")
            assert bob_fork.status_code == 201, bob_fork.text
            bob_fork_slug = bob_fork.json()["visualization"]["slug"]
            assert bob_fork.json()["forkedFrom"]["id"] == pub_id
            assert bob_fork.json()["visualization"]["datasetId"] == showcase["datasetId"]
            assert (await client.get("/api/v1/auth/me")).json()["user"]["storageUsedBytes"] == 0

            # Bob cannot delete Alice's viz -> 404
            assert (await client.delete(f"/api/v1/visualizations/{pub_slug}")).status_code == 404

            # Alice deletes public source -> Bob's forked_from_id becomes None
            await _logout(client)
            await _login(client, "alice@example.com")
            del_pub = await client.delete(f"/api/v1/visualizations/{pub_slug}")
            assert del_pub.status_code == 200

            await _logout(client)
            await _login(client, "bob@example.com")
            bob_after = await client.get(f"/api/v1/visualizations/{bob_fork_slug}")
            assert bob_after.status_code == 200
            assert bob_after.json()["visualization"]["forkedFromId"] is None
            assert bob_after.json()["forkedFrom"] is None

            # Visualization referenced by a StorySlide cannot be deleted -> 409 Conflict
            bob_viz_id = bob_after.json()["visualization"]["id"]
            async with app.state.session_factory() as db:
                bob_user = (
                    await db.execute(select(User).where(User.email == "bob@example.com"))
                ).scalar_one()
                story = Story(
                    id=str(uuid.uuid4()),
                    slug="bob-story-1",
                    title="Bob Story",
                    owner_id=bob_user.id,
                    visibility="private",
                )
                slide = StorySlide(
                    id=str(uuid.uuid4()),
                    story_id=story.id,
                    visualization_id=bob_viz_id,
                    sort_order=0,
                    headline="Slide 1",
                )
                db.add(story)
                db.add(slide)
                await db.commit()

            blocked_del = await client.delete(f"/api/v1/visualizations/{bob_fork_slug}")
            assert blocked_del.status_code == 409


@pytest.mark.asyncio
async def test_visualization_quota_enforced_on_create_and_fork(tmp_path: Path):
    settings = _make_settings(tmp_path, "v4", max_user_visualizations=1)
    app = create_app(settings=settings)
    async with app.router.lifespan_context(app):
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            showcase = await _get_curated_showcase(client)
            await _register(client, "quota@example.com", "Quota")

            first = await client.post(
                "/api/v1/visualizations",
                json={
                    "title": "First Viz",
                    "templateSlug": showcase["templateSlug"],
                    "datasetId": showcase["datasetId"],
                },
            )
            assert first.status_code == 201

            second = await client.post(
                "/api/v1/visualizations",
                json={
                    "title": "Second Viz",
                    "templateSlug": showcase["templateSlug"],
                    "datasetId": showcase["datasetId"],
                },
            )
            assert second.status_code == 409
            assert "detail" in second.json()
            assert second.json()["quota"]["visualizationsUsed"] == 1
            assert second.json()["quota"]["maxVisualizations"] == 1

            fork_blocked = await client.post(f"/api/v1/visualizations/{showcase['slug']}/fork")
            assert fork_blocked.status_code == 409
            assert "detail" in fork_blocked.json()
            assert fork_blocked.json()["quota"]["visualizationsUsed"] == 1


@pytest.mark.asyncio
async def test_frame_headers_middleware(tmp_path: Path):
    settings = _make_settings(tmp_path, "v5", embed_frame_ancestors="*")
    app = create_app(settings=settings)
    async with app.router.lifespan_context(app):
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            normal = await client.get("/api/v1/health")
            assert normal.status_code == 200
            assert normal.headers.get("x-frame-options") == "SAMEORIGIN"
            assert "content-security-policy" not in normal.headers

            embed = await client.get("/embed/some-slug")
            assert "x-frame-options" not in embed.headers
            assert embed.headers.get("content-security-policy") == "frame-ancestors *"
