import json
from pathlib import Path
import shutil

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import Settings
from app.db.models import Dataset, Template, Visualization
from app.services.dataset_service import parse_dataset_bytes

SEEDS_DIR = Path(__file__).resolve().parents[2] / "seeds"


async def seed_database(session: AsyncSession, settings: Settings) -> dict[str, int]:
    """Idempotently upsert curated templates, datasets, and showcase visualizations."""
    manifest = json.loads((SEEDS_DIR / "manifest.json").read_text(encoding="utf-8"))
    curated_dir = settings.datasets_path / "curated"
    curated_dir.mkdir(parents=True, exist_ok=True)

    counts = {"templates": 0, "datasets": 0, "visualizations": 0}

    for item in manifest["templates"]:
        existing = (
            await session.execute(select(Template).where(Template.slug == item["slug"]))
        ).scalar_one_or_none()
        if existing is None:
            session.add(
                Template(
                    slug=item["slug"],
                    name=item["name"],
                    category=item["category"],
                    description=item["description"],
                    supports_animation=item["supports_animation"],
                    variants_json=item["variants_json"],
                    default_config_json=item["default_config_json"],
                    enabled=True,
                    sort_order=item["sort_order"],
                )
            )
            counts["templates"] += 1
        else:
            existing.name = item["name"]
            existing.category = item["category"]
            existing.description = item["description"]
            existing.supports_animation = item["supports_animation"]
            existing.variants_json = item["variants_json"]
            existing.default_config_json = item["default_config_json"]
            existing.sort_order = item["sort_order"]

    await session.flush()

    for sc in manifest["showcases"]:
        src_file = SEEDS_DIR / "datasets" / sc["filename"]
        dst_file = curated_dir / sc["filename"]
        if not dst_file.exists():
            shutil.copy2(src_file, dst_file)

        raw = dst_file.read_bytes()
        parsed = parse_dataset_bytes(raw, "csv")
        rel_path = f"curated/{sc['filename']}"

        existing_ds = (
            await session.execute(select(Dataset).where(Dataset.slug == sc["dataset_slug"]))
        ).scalar_one_or_none()
        if existing_ds is None:
            session.add(
                Dataset(
                    id=sc["dataset_id"],
                    slug=sc["dataset_slug"],
                    title=sc["title"],
                    description=sc["subtitle"],
                    source_name=sc["source_name"],
                    source_url=sc["source_url"],
                    file_path=rel_path,
                    file_format="csv",
                    byte_size=len(raw),
                    row_count=len(parsed["rows"]),
                    column_summary_json=parsed["columns"],
                    visibility="curated",
                )
            )
            counts["datasets"] += 1

        existing_viz = (
            await session.execute(select(Visualization).where(Visualization.slug == sc["viz_slug"]))
        ).scalar_one_or_none()
        if existing_viz is None:
            session.add(
                Visualization(
                    id=sc["viz_id"],
                    slug=sc["viz_slug"],
                    title=sc["title"],
                    subtitle=sc["subtitle"],
                    template_slug=sc["template_slug"],
                    dataset_id=sc["dataset_id"],
                    column_mapping_json=sc["column_mapping_json"],
                    config_json=sc["config_json"],
                    is_curated=True,
                    is_featured=sc["is_featured"],
                )
            )
            counts["visualizations"] += 1

    await session.commit()
    return counts
