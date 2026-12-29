from pathlib import Path
import pytest
from sqlalchemy import func, select

from app.config import Settings
from app.db.models import Base, Dataset, Template, Visualization
from app.db.session import create_db_engine, create_session_factory
from app.services.seed_loader import seed_database


@pytest.mark.asyncio
async def test_seed_loader_is_idempotent_and_copies_datasets(tmp_path: Path):
    db_url = f"sqlite+aiosqlite:///{(tmp_path / 'seed.db').as_posix()}"
    settings = Settings(database_url=db_url, data_dir=str(tmp_path / "data"))
    engine = create_db_engine(db_url)
    try:
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)

        factory = create_session_factory(engine)
        async with factory() as session:
            first = await seed_database(session, settings)
            assert first["templates"] == 6
            assert first["datasets"] == 6
            assert first["visualizations"] == 6

        async with factory() as session:
            second = await seed_database(session, settings)
            assert second == {"templates": 0, "datasets": 0, "visualizations": 0}
            tpl_count = (await session.execute(select(func.count(Template.id)))).scalar_one()
            ds_count = (await session.execute(select(func.count(Dataset.id)))).scalar_one()
            viz_count = (await session.execute(select(func.count(Visualization.id)))).scalar_one()
            featured = (
                await session.execute(select(Visualization).where(Visualization.is_featured.is_(True)))
            ).scalar_one()

            assert tpl_count == 6
            assert ds_count == 6
            assert viz_count == 6
            assert featured.slug == "east-asian-go-champions-1980-2026"
            assert (settings.datasets_path / "curated" / "go-champions-1980-2026.csv").is_file()
    finally:
        await engine.dispose()
