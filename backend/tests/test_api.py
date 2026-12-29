from pathlib import Path
from httpx import ASGITransport, AsyncClient
import pytest
from sqlalchemy import select

from app.config import Settings
from app.db.models import VisitLog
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


@pytest.mark.asyncio
async def test_api_filters_not_found_and_privacy(tmp_path: Path):
    settings = Settings(
        database_url=f"sqlite+aiosqlite:///{(tmp_path / 'api2.db').as_posix()}",
        data_dir=str(tmp_path / "data"),
    )
    app = create_app(settings=settings)
    async with app.router.lifespan_context(app):
        transport = ASGITransport(app=app, client=("203.0.113.42", 12345))
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            by_cat = await client.get("/api/v1/showcases?category=races")
            assert by_cat.status_code == 200
            assert len(by_cat.json()) >= 1
            assert all(item["category"] == "races" for item in by_cat.json())

            missing_showcase = await client.get("/api/v1/showcases/does-not-exist")
            assert missing_showcase.status_code == 404

            missing_dataset = await client.get("/api/v1/datasets/missing-id/data")
            assert missing_dataset.status_code == 404

            visit = await client.post(
                "/api/v1/events/visit",
                json={"eventType": "page_view", "path": "/"},
                headers={"User-Agent": "LumenaTestAgent/1.0"},
            )
            assert visit.status_code == 201
            visit_id = visit.json()["id"]

        async with app.state.session_factory() as session:
            entry = (
                await session.execute(select(VisitLog).where(VisitLog.id == visit_id))
            ).scalar_one()
            assert entry.session_hash is not None
            assert len(entry.session_hash) == 64
            assert "203.0.113.42" not in entry.session_hash


@pytest.mark.asyncio
async def test_spa_static_serving_and_api_404(tmp_path: Path):
    static_dir = tmp_path / "dist"
    (static_dir / "assets").mkdir(parents=True)
    (static_dir / "index.html").write_text("<html><body>Lumena SPA</body></html>", encoding="utf-8")
    (static_dir / "assets" / "app.js").write_text("console.log('ok');", encoding="utf-8")

    settings = Settings(
        database_url=f"sqlite+aiosqlite:///{(tmp_path / 'spa.db').as_posix()}",
        data_dir=str(tmp_path / "data"),
    )
    app = create_app(settings=settings, static_dir=static_dir)
    async with app.router.lifespan_context(app):
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            root = await client.get("/")
            assert root.status_code == 200
            assert "Lumena SPA" in root.text

            spa_route = await client.get("/studio/bar-chart-race")
            assert spa_route.status_code == 200
            assert "Lumena SPA" in spa_route.text

            asset = await client.get("/assets/app.js")
            assert asset.status_code == 200
            assert "console.log('ok');" in asset.text

            api_missing = await client.get("/api/v1/unknown-endpoint")
            assert api_missing.status_code == 404
