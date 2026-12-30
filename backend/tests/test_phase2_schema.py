from pathlib import Path
from alembic import command
from alembic.config import Config
import pytest
from sqlalchemy import inspect

from app.config import Settings
from app.db.session import create_db_engine, to_sync_database_url


def test_phase2_settings_defaults_and_app_version():
    settings = Settings()
    assert settings.session_ttl_days == 30
    assert settings.cookie_secure is False
    assert settings.max_user_storage_mb == 250
    assert settings.max_user_storage_bytes == 250 * 1024 * 1024
    assert settings.max_user_visualizations == 100
    assert settings.max_user_stories == 50
    assert settings.embed_frame_ancestors == "*"

    version_file = Path(__file__).resolve().parents[2] / "VERSION"
    expected_version = version_file.read_text(encoding="utf-8").strip()
    assert settings.app_version == expected_version


@pytest.mark.asyncio
async def test_phase2_migration_upgrade_downgrade_roundtrip(tmp_path: Path):
    db_file = tmp_path / "test_phase2.db"
    db_url = f"sqlite+aiosqlite:///{db_file.as_posix()}"

    alembic_cfg = Config(str(Path(__file__).resolve().parents[1] / "alembic.ini"))
    alembic_cfg.set_main_option("sqlalchemy.url", to_sync_database_url(db_url))

    # Upgrade to head (0002_phase2_accounts_stories)
    command.upgrade(alembic_cfg, "head")

    engine = create_db_engine(db_url)
    try:
        async with engine.connect() as conn:
            tables = set(await conn.run_sync(lambda sc: inspect(sc).get_table_names()))
            assert {"users", "sessions", "stories", "story_slides"}.issubset(tables)

            users_cols = {c["name"] for c in await conn.run_sync(lambda sc: inspect(sc).get_columns("users"))}
            assert {
                "id",
                "email",
                "display_name",
                "password_hash",
                "role",
                "is_active",
                "storage_used_bytes",
                "created_at",
                "updated_at",
            }.issubset(users_cols)

            sessions_cols = {c["name"] for c in await conn.run_sync(lambda sc: inspect(sc).get_columns("sessions"))}
            assert {"id", "user_id", "expires_at", "user_agent", "created_at"}.issubset(sessions_cols)

            stories_cols = {c["name"] for c in await conn.run_sync(lambda sc: inspect(sc).get_columns("stories"))}
            assert {
                "id",
                "slug",
                "title",
                "description",
                "visibility",
                "allow_embed",
                "owner_id",
                "view_count",
                "created_at",
                "updated_at",
            }.issubset(stories_cols)

            slides_cols = {c["name"] for c in await conn.run_sync(lambda sc: inspect(sc).get_columns("story_slides"))}
            assert {
                "id",
                "story_id",
                "visualization_id",
                "sort_order",
                "headline",
                "caption",
                "timeline_t",
                "autoplay",
                "config_overrides_json",
            }.issubset(slides_cols)

            viz_cols = {c["name"] for c in await conn.run_sync(lambda sc: inspect(sc).get_columns("visualizations"))}
            assert {"visibility", "forked_from_id", "allow_embed"}.issubset(viz_cols)
    finally:
        await engine.dispose()

    # Downgrade -1 back to 0001_initial_schema
    command.downgrade(alembic_cfg, "-1")

    engine = create_db_engine(db_url)
    try:
        async with engine.connect() as conn:
            tables = set(await conn.run_sync(lambda sc: inspect(sc).get_table_names()))
            assert {"users", "sessions", "stories", "story_slides"}.isdisjoint(tables)

            viz_cols = {c["name"] for c in await conn.run_sync(lambda sc: inspect(sc).get_columns("visualizations"))}
            assert {"visibility", "forked_from_id", "allow_embed"}.isdisjoint(viz_cols)
    finally:
        await engine.dispose()

    # Re-upgrade to head
    command.upgrade(alembic_cfg, "head")

    engine = create_db_engine(db_url)
    try:
        async with engine.connect() as conn:
            tables = set(await conn.run_sync(lambda sc: inspect(sc).get_table_names()))
            assert {"users", "sessions", "stories", "story_slides"}.issubset(tables)

            viz_cols = {c["name"] for c in await conn.run_sync(lambda sc: inspect(sc).get_columns("visualizations"))}
            assert {"visibility", "forked_from_id", "allow_embed"}.issubset(viz_cols)
    finally:
        await engine.dispose()
