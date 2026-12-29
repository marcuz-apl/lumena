from pathlib import Path
from alembic import command
from alembic.config import Config
import pytest
from sqlalchemy import inspect, text

from app.config import Settings
from app.db.models import Dataset, Template, Visualization, VisitLog
from app.db.session import create_db_engine, create_session_factory, to_sync_database_url


@pytest.mark.asyncio
async def test_alembic_roundtrip_and_models(tmp_path: Path):
    db_file = tmp_path / "test_lumena.db"
    db_url = f"sqlite+aiosqlite:///{db_file.as_posix()}"

    alembic_cfg = Config(str(Path(__file__).resolve().parents[1] / "alembic.ini"))
    alembic_cfg.set_main_option("sqlalchemy.url", to_sync_database_url(db_url))
    command.upgrade(alembic_cfg, "head")

    engine = create_db_engine(db_url)
    try:
        async with engine.connect() as conn:
            tables = await conn.run_sync(lambda sync_conn: inspect(sync_conn).get_table_names())
            assert {"templates", "datasets", "visualizations", "visit_logs"}.issubset(set(tables))
            journal = (await conn.execute(text("PRAGMA journal_mode"))).scalar_one()
            assert journal.lower() == "wal"

        session_factory = create_session_factory(engine)
        async with session_factory() as session:
            tpl = Template(
                slug="bar-chart-race",
                name="Bar Chart Race",
                category="races",
                description="Animated horizontal ranking race",
                supports_animation=True,
                variants_json=[{"id": "horizontal-race", "label": "Horizontal Race"}],
                default_config_json={"maxBars": 12},
                enabled=True,
                sort_order=1,
            )
            ds = Dataset(
                id="11111111-1111-1111-1111-111111111111",
                slug="go-champions",
                title="Go Champions",
                file_path="curated/go-champions-1980-2026.csv",
                file_format="csv",
                byte_size=1024,
                row_count=12,
                column_summary_json=[{"name": "Player", "type": "string", "samples": ["Lee Chang-ho"]}],
                visibility="curated",
            )
            viz = Visualization(
                id="22222222-2222-2222-2222-222222222222",
                slug="east-asian-go-champions-1980-2026",
                title="East Asian Professional Go Champions (1980-2026)",
                template_slug="bar-chart-race",
                dataset_id=ds.id,
                column_mapping_json={"entity": "Player", "group": "Country"},
                config_json={"palette": "editorial"},
                is_curated=True,
                is_featured=True,
            )
            log = VisitLog(
                event_type="showcase_view",
                path="/v/east-asian-go-champions-1980-2026",
                viz_slug=viz.slug,
                template_slug=tpl.slug,
                session_hash="a" * 64,
            )
            session.add_all([tpl, ds, viz, log])
            await session.commit()

        settings = Settings(database_url=db_url, data_dir=str(tmp_path))
        assert settings.db_dialect == "sqlite"
        assert settings.max_guest_upload_bytes == 10 * 1024 * 1024
        assert settings.max_user_upload_bytes == 50 * 1024 * 1024
        assert settings.data_path == tmp_path.resolve()
        assert settings.datasets_path == tmp_path.resolve() / "datasets"
    finally:
        await engine.dispose()

    command.downgrade(alembic_cfg, "base")


def test_dialect_and_sync_url_conversions():
    assert to_sync_database_url("sqlite+aiosqlite:///./lumena.db") == "sqlite:///./lumena.db"
    assert (
        to_sync_database_url("postgresql+asyncpg://lumena:lumena@postgres:5432/lumena")
        == "postgresql+psycopg://lumena:lumena@postgres:5432/lumena"
    )
    assert (
        to_sync_database_url("mysql+aiomysql://lumena:lumena@mariadb:3306/lumena")
        == "mysql+pymysql://lumena:lumena@mariadb:3306/lumena"
    )
    assert Settings(database_url="postgresql+asyncpg://u:p@h/d").db_dialect == "postgresql"
    assert Settings(database_url="mysql+aiomysql://u:p@h/d").db_dialect == "mariadb"
    assert Settings(database_url="sqlite+aiosqlite:///./lumena.db").db_dialect == "sqlite"
