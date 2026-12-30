from pathlib import Path

from httpx import ASGITransport, AsyncClient
import pytest

from app.config import Settings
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


async def _get_curated_showcase(client: AsyncClient) -> dict:
    resp = await client.get("/api/v1/showcases")
    assert resp.status_code == 200, resp.text
    items = resp.json()
    assert len(items) > 0
    return items[0]


async def _create_viz(
    client: AsyncClient,
    showcase: dict,
    title: str,
    visibility: str = "private",
    allow_embed: bool = True,
) -> dict:
    resp = await client.post(
        "/api/v1/visualizations",
        json={
            "title": title,
            "templateSlug": showcase["templateSlug"],
            "datasetId": showcase["datasetId"],
            "visibility": visibility,
            "allowEmbed": allow_embed,
        },
    )
    assert resp.status_code == 201, resp.text
    return resp.json()["visualization"]


@pytest.mark.asyncio
async def test_stories_create_mine_and_public_listing(tmp_path: Path):
    app = create_app(settings=_make_settings(tmp_path, "s1"))
    async with app.router.lifespan_context(app):
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            # Auth required for POST and GET /mine
            assert (
                await client.post("/api/v1/stories", json={"title": "Guest Story"})
            ).status_code == 401
            assert (await client.get("/api/v1/stories/mine")).status_code == 401

            # Public listing works for guests
            empty_pub = await client.get("/api/v1/stories/public")
            assert empty_pub.status_code == 200
            assert empty_pub.json() == []

            await _register(client, "alice@example.com", "Alice")
            s_priv = await client.post(
                "/api/v1/stories",
                json={"title": "Private Story", "description": "secret"},
            )
            assert s_priv.status_code == 201, s_priv.text
            assert s_priv.json()["visibility"] == "private"
            assert s_priv.json()["allowEmbed"] is True
            assert s_priv.json()["isOwner"] is True
            assert s_priv.json()["slides"] == []

            s_unlisted = await client.post(
                "/api/v1/stories",
                json={"title": "Unlisted Story", "visibility": "unlisted"},
            )
            assert s_unlisted.status_code == 201, s_unlisted.text

            s_pub = await client.post(
                "/api/v1/stories",
                json={"title": "Public Story", "visibility": "public", "allowEmbed": True},
            )
            assert s_pub.status_code == 201, s_pub.text

            # GET /stories/mine returns all 3 with slideCount=0
            mine = await client.get("/api/v1/stories/mine")
            assert mine.status_code == 200, mine.text
            mine_items = mine.json()
            assert len(mine_items) == 3
            assert all(item["slideCount"] == 0 for item in mine_items)

            # GET /stories/public returns ONLY public stories
            await _logout(client)
            pub_list = await client.get("/api/v1/stories/public")
            assert pub_list.status_code == 200, pub_list.text
            pub_items = pub_list.json()
            assert len(pub_items) == 1
            assert pub_items[0]["slug"] == s_pub.json()["slug"]
            assert pub_items[0]["slideCount"] == 0

            # Respects limit query param
            pub_limited = await client.get("/api/v1/stories/public?limit=0")
            assert pub_limited.status_code == 200
            assert pub_limited.json() == []


@pytest.mark.asyncio
async def test_story_quota_exceeded(tmp_path: Path):
    settings = _make_settings(tmp_path, "s2", max_user_stories=1)
    app = create_app(settings=settings)
    async with app.router.lifespan_context(app):
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            await _register(client, "quota@example.com", "Quota")

            first = await client.post("/api/v1/stories", json={"title": "First Story"})
            assert first.status_code == 201, first.text

            second = await client.post("/api/v1/stories", json={"title": "Second Story"})
            assert second.status_code == 409, second.text
            body = second.json()
            assert "detail" in body
            assert body["quota"]["storiesUsed"] == 1
            assert body["quota"]["maxStories"] == 1


@pytest.mark.asyncio
async def test_slides_replace_ordering_clamping_and_foreign_private_rejected(tmp_path: Path):
    app = create_app(settings=_make_settings(tmp_path, "s3"))
    async with app.router.lifespan_context(app):
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            showcase = await _get_curated_showcase(client)

            # Bob creates a private visualization
            await _register(client, "bob@example.com", "Bob")
            bob_priv_viz = await _create_viz(client, showcase, "Bob Private", visibility="private")
            await _logout(client)

            # Alice creates a story and two visualizations
            await _register(client, "alice@example.com", "Alice")
            alice_v1 = await _create_viz(client, showcase, "Alice V1", visibility="public")
            story = (
                await client.post(
                    "/api/v1/stories",
                    json={"title": "Alice Deck", "visibility": "public"},
                )
            ).json()
            story_slug = story["slug"]

            # Rejects another user's private visualization -> 404
            bad_put = await client.put(
                f"/api/v1/stories/{story_slug}/slides",
                json={
                    "slides": [
                        {
                            "visualizationId": bob_priv_viz["id"],
                            "headline": "Steal",
                            "timelineT": 0.5,
                        }
                    ]
                },
            )
            assert bad_put.status_code == 404

            # Atomic replace with ordering 0..N-1 and timelineT clamping
            put_resp = await client.put(
                f"/api/v1/stories/{story_slug}/slides",
                json={
                    "slides": [
                        {
                            "visualizationId": showcase["id"],
                            "headline": "Slide Zero",
                            "caption": "Curated intro",
                            "timelineT": -0.5,
                            "autoplay": True,
                            "configOverrides": {"showLegend": False},
                        },
                        {
                            "visualizationId": alice_v1["id"],
                            "headline": "Slide One",
                            "timelineT": 2.4,
                            "autoplay": False,
                        },
                    ]
                },
            )
            assert put_resp.status_code == 200, put_resp.text
            slides = put_resp.json()["slides"]
            assert len(slides) == 2
            assert slides[0]["sortOrder"] == 0
            assert slides[0]["headline"] == "Slide Zero"
            assert slides[0]["timelineT"] == 0.0
            assert slides[0]["autoplay"] is True
            assert slides[0]["configOverrides"] == {"showLegend": False}
            assert slides[0]["inaccessible"] is False
            assert slides[0]["visualization"]["visualization"]["id"] == showcase["id"]

            assert slides[1]["sortOrder"] == 1
            assert slides[1]["headline"] == "Slide One"
            assert slides[1]["timelineT"] == 1.0
            assert slides[1]["inaccessible"] is False
            assert slides[1]["visualization"]["visualization"]["id"] == alice_v1["id"]

            # Replacing again replaces atomically (reorders to single slide)
            put_replace = await client.put(
                f"/api/v1/stories/{story_slug}/slides",
                json={
                    "slides": [
                        {
                            "visualizationId": alice_v1["id"],
                            "headline": "Only Slide",
                            "timelineT": 0.25,
                        }
                    ]
                },
            )
            assert put_replace.status_code == 200, put_replace.text
            replaced = put_replace.json()["slides"]
            assert len(replaced) == 1
            assert replaced[0]["sortOrder"] == 0
            assert replaced[0]["headline"] == "Only Slide"
            assert replaced[0]["timelineT"] == 0.25

            # slideCount in /stories/mine reflects the 1 slide
            mine = (await client.get("/api/v1/stories/mine")).json()
            assert mine[0]["slideCount"] == 1


@pytest.mark.asyncio
async def test_story_visibility_view_count_and_inaccessible_slide(tmp_path: Path):
    app = create_app(settings=_make_settings(tmp_path, "s4"))
    async with app.router.lifespan_context(app):
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            showcase = await _get_curated_showcase(client)
            await _register(client, "alice@example.com", "Alice")
            pub_viz = await _create_viz(client, showcase, "Soon Private", visibility="public")

            priv_story = (
                await client.post(
                    "/api/v1/stories",
                    json={"title": "Private Deck", "visibility": "private"},
                )
            ).json()
            priv_slug = priv_story["slug"]

            # Attach slide to private story
            assert (
                await client.put(
                    f"/api/v1/stories/{priv_slug}/slides",
                    json={
                        "slides": [
                            {
                                "visualizationId": pub_viz["id"],
                                "headline": "Dynamic Slide",
                                "timelineT": 0.7,
                            }
                        ]
                    },
                )
            ).status_code == 200

            # Owner view does NOT increment viewCount
            owner_get = await client.get(f"/api/v1/stories/{priv_slug}")
            assert owner_get.status_code == 200
            assert owner_get.json()["isOwner"] is True
            assert owner_get.json()["viewCount"] == 0

            # Guest & other user get 404 for private story
            await _logout(client)
            assert (await client.get(f"/api/v1/stories/{priv_slug}")).status_code == 404
            await _register(client, "bob@example.com", "Bob")
            assert (await client.get(f"/api/v1/stories/{priv_slug}")).status_code == 404
            await _logout(client)

            # Alice makes story unlisted, then makes the slide's viz private
            await _login(client, "alice@example.com")
            assert (
                await client.patch(
                    f"/api/v1/stories/{priv_slug}",
                    json={"visibility": "unlisted"},
                )
            ).status_code == 200
            assert (
                await client.patch(
                    f"/api/v1/visualizations/{pub_viz['slug']}",
                    json={"visibility": "private"},
                )
            ).status_code == 200

            # Owner STILL sees the slide visualization hydrated
            owner_after = await client.get(f"/api/v1/stories/{priv_slug}")
            assert owner_after.status_code == 200
            assert owner_after.json()["slides"][0]["inaccessible"] is False
            assert owner_after.json()["slides"][0]["visualization"] is not None
            assert owner_after.json()["viewCount"] == 0

            # Non-owner gets 200, viewCount=1, and inaccessible=True / visualization=None
            await _logout(client)
            guest_get = await client.get(f"/api/v1/stories/{priv_slug}")
            assert guest_get.status_code == 200
            assert guest_get.json()["isOwner"] is False
            assert guest_get.json()["viewCount"] == 1
            slide = guest_get.json()["slides"][0]
            assert slide["inaccessible"] is True
            assert slide["visualization"] is None

            # Bob also sees inaccessible=True and increments viewCount to 2
            await _login(client, "bob@example.com")
            bob_get = await client.get(f"/api/v1/stories/{priv_slug}")
            assert bob_get.status_code == 200
            assert bob_get.json()["viewCount"] == 2
            assert bob_get.json()["slides"][0]["inaccessible"] is True
            assert bob_get.json()["slides"][0]["visualization"] is None


@pytest.mark.asyncio
async def test_story_patch_delete_owner_only_and_cascade(tmp_path: Path):
    app = create_app(settings=_make_settings(tmp_path, "s5"))
    async with app.router.lifespan_context(app):
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            showcase = await _get_curated_showcase(client)
            await _register(client, "alice@example.com", "Alice")
            story = (
                await client.post(
                    "/api/v1/stories",
                    json={"title": "Original", "visibility": "public"},
                )
            ).json()
            slug = story["slug"]

            await client.put(
                f"/api/v1/stories/{slug}/slides",
                json={"slides": [{"visualizationId": showcase["id"], "headline": "S1"}]},
            )

            # Non-owner cannot PATCH, PUT slides, or DELETE
            await _logout(client)
            await _register(client, "bob@example.com", "Bob")
            assert (
                await client.patch(f"/api/v1/stories/{slug}", json={"title": "Nope"})
            ).status_code == 404
            assert (
                await client.put(f"/api/v1/stories/{slug}/slides", json={"slides": []})
            ).status_code == 404
            assert (await client.delete(f"/api/v1/stories/{slug}")).status_code == 404

            # Owner PATCH and DELETE (cascades slides)
            await _logout(client)
            await _login(client, "alice@example.com")
            patched = await client.patch(
                f"/api/v1/stories/{slug}",
                json={"title": "Updated Title", "description": "New desc", "allowEmbed": False},
            )
            assert patched.status_code == 200, patched.text
            assert patched.json()["title"] == "Updated Title"
            assert patched.json()["description"] == "New desc"
            assert patched.json()["allowEmbed"] is False

            deleted = await client.delete(f"/api/v1/stories/{slug}")
            assert deleted.status_code == 200
            assert (await client.get(f"/api/v1/stories/{slug}")).status_code == 404


@pytest.mark.asyncio
async def test_embed_visualization_and_story_endpoints(tmp_path: Path):
    app = create_app(settings=_make_settings(tmp_path, "s6"))
    async with app.router.lifespan_context(app):
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            showcase = await _get_curated_showcase(client)
            await _register(client, "alice@example.com", "Alice")

            v_priv = await _create_viz(client, showcase, "V Priv", visibility="private", allow_embed=True)
            v_no_embed = await _create_viz(client, showcase, "V NoEmbed", visibility="public", allow_embed=False)
            v_unlisted = await _create_viz(client, showcase, "V Unlisted", visibility="unlisted", allow_embed=True)
            v_public = await _create_viz(client, showcase, "V Public", visibility="public", allow_embed=True)

            s_priv = (
                await client.post(
                    "/api/v1/stories",
                    json={"title": "S Priv", "visibility": "private", "allowEmbed": True},
                )
            ).json()
            s_no_embed = (
                await client.post(
                    "/api/v1/stories",
                    json={"title": "S NoEmbed", "visibility": "public", "allowEmbed": False},
                )
            ).json()
            s_unlisted = (
                await client.post(
                    "/api/v1/stories",
                    json={"title": "S Unlisted", "visibility": "unlisted", "allowEmbed": True},
                )
            ).json()
            s_public = (
                await client.post(
                    "/api/v1/stories",
                    json={"title": "S Public", "visibility": "public", "allowEmbed": True},
                )
            ).json()

            await _logout(client)

            # Visualization embed matrix
            assert (await client.get(f"/api/v1/embed/{v_priv['slug']}")).status_code == 404
            assert (await client.get(f"/api/v1/embed/{v_no_embed['slug']}")).status_code == 404

            e_unlisted = await client.get(f"/api/v1/embed/{v_unlisted['slug']}")
            assert e_unlisted.status_code == 200, e_unlisted.text
            assert e_unlisted.json()["visualization"]["viewCount"] == 1

            e_public = await client.get(f"/api/v1/embed/{v_public['slug']}")
            assert e_public.status_code == 200, e_public.text
            assert e_public.json()["visualization"]["viewCount"] == 1

            # Curated showcase also embeddable
            e_curated = await client.get(f"/api/v1/embed/{showcase['slug']}")
            assert e_curated.status_code == 200, e_curated.text

            # Story embed matrix
            assert (await client.get(f"/api/v1/embed/story/{s_priv['slug']}")).status_code == 404
            assert (await client.get(f"/api/v1/embed/story/{s_no_embed['slug']}")).status_code == 404

            es_unlisted = await client.get(f"/api/v1/embed/story/{s_unlisted['slug']}")
            assert es_unlisted.status_code == 200, es_unlisted.text
            assert es_unlisted.json()["viewCount"] == 1

            es_public = await client.get(f"/api/v1/embed/story/{s_public['slug']}")
            assert es_public.status_code == 200, es_public.text
            assert es_public.json()["viewCount"] == 1
