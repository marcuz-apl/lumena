from pathlib import Path
import uuid

from httpx import ASGITransport, AsyncClient
import pytest
from sqlalchemy import select

from app.config import Settings
from app.db.models import Dataset, Template, User, Visualization
from app.main import create_app


def _make_csv(target_bytes: int) -> bytes:
    header = "entity,year,value\n"
    line = "Alpha,2024,123.45\n"
    repeats = max(1, (target_bytes - len(header)) // len(line))
    return (header + line * repeats).encode("utf-8")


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


@pytest.mark.asyncio
async def test_parse_respects_guest_vs_user_upload_limits(tmp_path: Path):
    settings = Settings(
        database_url=f"sqlite+aiosqlite:///{(tmp_path / 'q1.db').as_posix()}",
        data_dir=str(tmp_path / "data"),
        max_guest_upload_mb=1,
        max_user_upload_mb=2,
        max_user_storage_mb=5,
    )
    app = create_app(settings=settings)
    # ~1.2 MB: exceeds 1 MB guest limit, fits inside 2 MB user limit
    medium_csv = _make_csv(int(1.2 * 1024 * 1024))
    assert len(medium_csv) > settings.max_guest_upload_bytes
    assert len(medium_csv) < settings.max_user_upload_bytes

    async with app.router.lifespan_context(app):
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            # Guest exceeding max_guest_upload_bytes -> 413
            guest_resp = await client.post(
                "/api/v1/datasets/parse",
                files={"file": ("medium.csv", medium_csv, "text/csv")},
            )
            assert guest_resp.status_code == 413

            # Signed-in user allowed up to max_user_upload_bytes -> 200
            await _register(client, "alice@example.com", "Alice")
            user_resp = await client.post(
                "/api/v1/datasets/parse",
                files={"file": ("medium.csv", medium_csv, "text/csv")},
            )
            assert user_resp.status_code == 200
            assert len(user_resp.json()["rows"]) > 0

            # Signed-in user exceeding max_user_upload_bytes -> 413
            huge_csv = _make_csv(int(2.2 * 1024 * 1024))
            huge_resp = await client.post(
                "/api/v1/datasets/parse",
                files={"file": ("huge.csv", huge_csv, "text/csv")},
            )
            assert huge_resp.status_code == 413


@pytest.mark.asyncio
async def test_upload_quota_mine_and_delete(tmp_path: Path):
    settings = Settings(
        database_url=f"sqlite+aiosqlite:///{(tmp_path / 'q2.db').as_posix()}",
        data_dir=str(tmp_path / "data"),
        max_guest_upload_mb=1,
        max_user_upload_mb=2,
        max_user_storage_mb=2,
    )
    app = create_app(settings=settings)
    small_csv = _make_csv(int(1.1 * 1024 * 1024))

    async with app.router.lifespan_context(app):
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            # Guest upload -> 401
            unauth = await client.post(
                "/api/v1/datasets/upload",
                files={"file": ("a.csv", b"entity,value\nA,1\n", "text/csv")},
            )
            assert unauth.status_code == 401

            # Guest /mine -> 401
            unauth_mine = await client.get("/api/v1/datasets/mine")
            assert unauth_mine.status_code == 401

            # Register Alice and upload valid dataset
            reg = await _register(client, "alice@example.com", "Alice")
            user_id = reg["user"]["id"]

            upload_resp = await client.post(
                "/api/v1/datasets/upload",
                files={"file": ("sales.csv", small_csv, "text/csv")},
            )
            assert upload_resp.status_code == 201, upload_resp.text
            body = upload_resp.json()
            ds_id = body["dataset"]["id"]
            assert body["dataset"]["visibility"] == "private"
            assert body["dataset"]["byteSize"] == len(small_csv)
            assert body["dataset"]["referenceCount"] == 0
            assert body["quota"]["storageUsedBytes"] == len(small_csv)
            assert body["table"]["detectedShape"] in ("long", "wide")
            assert len(body["table"]["rows"]) > 0

            # Verify file written safely under DATA_DIR/datasets/users/{user_id}/{ds_id}.csv
            expected_path = settings.datasets_path / "users" / user_id / f"{ds_id}.csv"
            assert expected_path.is_file()
            assert expected_path.stat().st_size == len(small_csv)

            # Verify DB storage_used_bytes incremented
            async with app.state.session_factory() as db:
                alice = (await db.execute(select(User).where(User.id == user_id))).scalar_one()
                assert alice.storage_used_bytes == len(small_csv)

            # Exceeding max_user_storage_bytes -> 413 with detail + quota, no leftover file
            over_resp = await client.post(
                "/api/v1/datasets/upload",
                files={"file": ("overflow.csv", small_csv, "text/csv")},
            )
            assert over_resp.status_code == 413
            over_body = over_resp.json()
            assert isinstance(over_body.get("detail"), str)
            assert "quota" in over_body
            assert over_body["quota"]["storageUsedBytes"] == len(small_csv)
            assert over_body["quota"]["maxStorageBytes"] == settings.max_user_storage_bytes

            user_dir = settings.datasets_path / "users" / user_id
            assert sorted(p.name for p in user_dir.iterdir()) == [f"{ds_id}.csv"]

            async with app.state.session_factory() as db:
                alice = (await db.execute(select(User).where(User.id == user_id))).scalar_one()
                assert alice.storage_used_bytes == len(small_csv)

            # /datasets/mine returns dataset with referenceCount=0
            mine_resp = await client.get("/api/v1/datasets/mine")
            assert mine_resp.status_code == 200
            mine = mine_resp.json()
            assert len(mine) == 1
            assert mine[0]["id"] == ds_id
            assert mine[0]["referenceCount"] == 0

            # Reference dataset from a visualization -> DELETE returns 409
            viz_id = str(uuid.uuid4())
            async with app.state.session_factory() as db:
                tpl = (await db.execute(select(Template).limit(1))).scalar_one()
                viz = Visualization(
                    id=viz_id,
                    slug=f"test-viz-{viz_id[:8]}",
                    title="Test Viz",
                    template_slug=tpl.slug,
                    dataset_id=ds_id,
                    column_mapping_json={},
                    config_json={},
                    is_curated=False,
                    visibility="private",
                    owner_id=user_id,
                )
                db.add(viz)
                await db.commit()

            mine_ref = await client.get("/api/v1/datasets/mine")
            assert mine_ref.status_code == 200
            assert mine_ref.json()[0]["referenceCount"] == 1

            conflict_del = await client.delete(f"/api/v1/datasets/{ds_id}")
            assert conflict_del.status_code == 409

            # Another user trying to delete gets 404
            async with AsyncClient(transport=transport, base_url="http://test") as other:
                await _register(other, "bob@example.com", "Bob")
                other_del = await other.delete(f"/api/v1/datasets/{ds_id}")
                assert other_del.status_code == 404

            # Remove visualization reference -> DELETE succeeds, deletes file, decrements quota
            async with app.state.session_factory() as db:
                viz = (await db.execute(select(Visualization).where(Visualization.id == viz_id))).scalar_one()
                await db.delete(viz)
                await db.commit()

            ok_del = await client.delete(f"/api/v1/datasets/{ds_id}")
            assert ok_del.status_code == 200
            assert not expected_path.exists()

            async with app.state.session_factory() as db:
                alice = (await db.execute(select(User).where(User.id == user_id))).scalar_one()
                assert alice.storage_used_bytes == 0
                deleted_ds = (await db.execute(select(Dataset).where(Dataset.id == ds_id))).scalar_one_or_none()
                assert deleted_ds is None


@pytest.mark.asyncio
async def test_dataset_data_visibility_matrix(tmp_path: Path):
    settings = Settings(
        database_url=f"sqlite+aiosqlite:///{(tmp_path / 'q3.db').as_posix()}",
        data_dir=str(tmp_path / "data"),
    )
    app = create_app(settings=settings)
    csv_bytes = b"entity,year,value\nSolar,2024,42\n"

    async with app.router.lifespan_context(app):
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test") as guest:
            # Curated dataset is accessible to guest
            async with app.state.session_factory() as db:
                curated_ds = (
                    await db.execute(select(Dataset).where(Dataset.visibility == "curated").limit(1))
                ).scalar_one()
                curated_id = curated_ds.id

            curated_resp = await guest.get(f"/api/v1/datasets/{curated_id}/data")
            assert curated_resp.status_code == 200

        async with AsyncClient(transport=transport, base_url="http://test") as owner:
            reg = await _register(owner, "owner@example.com", "Owner")
            owner_id = reg["user"]["id"]
            up = await owner.post(
                "/api/v1/datasets/upload",
                files={"file": ("priv.csv", csv_bytes, "text/csv")},
            )
            assert up.status_code == 201
            ds_id = up.json()["dataset"]["id"]

            # Private user dataset accessible to owner
            assert (await owner.get(f"/api/v1/datasets/{ds_id}/data")).status_code == 200

        # Private user dataset -> 404 to guest and other user
        async with AsyncClient(transport=transport, base_url="http://test") as guest:
            assert (await guest.get(f"/api/v1/datasets/{ds_id}/data")).status_code == 404

        async with AsyncClient(transport=transport, base_url="http://test") as other:
            await _register(other, "other@example.com", "Other")
            assert (await other.get(f"/api/v1/datasets/{ds_id}/data")).status_code == 404

            # Once referenced by an unlisted visualization -> accessible to guest & other user
            viz_id = str(uuid.uuid4())
            async with app.state.session_factory() as db:
                tpl = (await db.execute(select(Template).limit(1))).scalar_one()
                db.add(
                    Visualization(
                        id=viz_id,
                        slug=f"unlisted-viz-{viz_id[:8]}",
                        title="Unlisted Viz",
                        template_slug=tpl.slug,
                        dataset_id=ds_id,
                        column_mapping_json={},
                        config_json={},
                        is_curated=False,
                        visibility="unlisted",
                        owner_id=owner_id,
                    )
                )
                await db.commit()

            assert (await other.get(f"/api/v1/datasets/{ds_id}/data")).status_code == 200

        async with AsyncClient(transport=transport, base_url="http://test") as guest:
            assert (await guest.get(f"/api/v1/datasets/{ds_id}/data")).status_code == 200

        # Change visualization to public -> still accessible
        async with app.state.session_factory() as db:
            viz = (await db.execute(select(Visualization).where(Visualization.id == viz_id))).scalar_one()
            viz.visibility = "public"
            await db.commit()

        async with AsyncClient(transport=transport, base_url="http://test") as guest:
            assert (await guest.get(f"/api/v1/datasets/{ds_id}/data")).status_code == 200
