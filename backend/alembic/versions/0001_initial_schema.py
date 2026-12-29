"""initial schema

Revision ID: 0001_initial_schema
Revises:
Create Date: 2026-12-29
"""
from alembic import op
import sqlalchemy as sa

revision = "0001_initial_schema"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "templates",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("slug", sa.String(length=64), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("category", sa.String(length=64), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("supports_animation", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("variants_json", sa.JSON(), nullable=False),
        sa.Column("default_config_json", sa.JSON(), nullable=False),
        sa.Column("enabled", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("sort_order", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("slug", name="uq_templates_slug"),
    )
    op.create_index("ix_templates_slug", "templates", ["slug"])
    op.create_index("ix_templates_category", "templates", ["category"])

    op.create_table(
        "datasets",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("slug", sa.String(length=120), nullable=True),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("source_name", sa.String(length=160), nullable=True),
        sa.Column("source_url", sa.String(length=500), nullable=True),
        sa.Column("file_path", sa.String(length=500), nullable=False),
        sa.Column("file_format", sa.String(length=16), nullable=False),
        sa.Column("byte_size", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("row_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("column_summary_json", sa.JSON(), nullable=False),
        sa.Column("visibility", sa.String(length=24), nullable=False, server_default="curated"),
        sa.Column("owner_id", sa.String(length=36), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("slug", name="uq_datasets_slug"),
    )
    op.create_index("ix_datasets_slug", "datasets", ["slug"])
    op.create_index("ix_datasets_owner_id", "datasets", ["owner_id"])

    op.create_table(
        "visualizations",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("slug", sa.String(length=120), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("subtitle", sa.String(length=300), nullable=True),
        sa.Column("template_slug", sa.String(length=64), sa.ForeignKey("templates.slug"), nullable=False),
        sa.Column("dataset_id", sa.String(length=36), sa.ForeignKey("datasets.id"), nullable=False),
        sa.Column("column_mapping_json", sa.JSON(), nullable=False),
        sa.Column("config_json", sa.JSON(), nullable=False),
        sa.Column("thumbnail_path", sa.String(length=500), nullable=True),
        sa.Column("is_curated", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("is_featured", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("view_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("owner_id", sa.String(length=36), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("slug", name="uq_visualizations_slug"),
    )
    op.create_index("ix_visualizations_slug", "visualizations", ["slug"])
    op.create_index("ix_visualizations_template_slug", "visualizations", ["template_slug"])
    op.create_index("ix_visualizations_dataset_id", "visualizations", ["dataset_id"])
    op.create_index("ix_visualizations_owner_id", "visualizations", ["owner_id"])

    op.create_table(
        "visit_logs",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("event_type", sa.String(length=32), nullable=False),
        sa.Column("path", sa.String(length=300), nullable=False),
        sa.Column("viz_slug", sa.String(length=120), nullable=True),
        sa.Column("template_slug", sa.String(length=64), nullable=True),
        sa.Column("referrer", sa.String(length=500), nullable=True),
        sa.Column("session_hash", sa.String(length=64), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_visit_logs_event_type", "visit_logs", ["event_type"])
    op.create_index("ix_visit_logs_viz_slug", "visit_logs", ["viz_slug"])
    op.create_index("ix_visit_logs_created_at", "visit_logs", ["created_at"])


def downgrade() -> None:
    op.drop_table("visit_logs")
    op.drop_table("visualizations")
    op.drop_table("datasets")
    op.drop_table("templates")
