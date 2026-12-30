"""phase 2 accounts, quotas, sharing, embeds and stories

Revision ID: 0002_phase2_accounts_stories
Revises: 0001_initial_schema
Create Date: 2026-12-30
"""
from alembic import op
import sqlalchemy as sa

revision = "0002_phase2_accounts_stories"
down_revision = "0001_initial_schema"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("email", sa.String(length=255), nullable=False),
        sa.Column("display_name", sa.String(length=120), nullable=False),
        sa.Column("password_hash", sa.String(length=255), nullable=False),
        sa.Column("role", sa.String(length=24), nullable=False, server_default="user"),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("storage_used_bytes", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("email", name="uq_users_email"),
    )
    op.create_index("ix_users_email", "users", ["email"])

    op.create_table(
        "sessions",
        sa.Column("id", sa.String(length=64), primary_key=True),
        sa.Column("user_id", sa.String(length=36), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("user_agent", sa.String(length=300), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_sessions_user_id", "sessions", ["user_id"])
    op.create_index("ix_sessions_expires_at", "sessions", ["expires_at"])

    op.create_table(
        "stories",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("slug", sa.String(length=120), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("visibility", sa.String(length=24), nullable=False, server_default="private"),
        sa.Column("allow_embed", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("owner_id", sa.String(length=36), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("view_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("slug", name="uq_stories_slug"),
    )
    op.create_index("ix_stories_slug", "stories", ["slug"])
    op.create_index("ix_stories_visibility", "stories", ["visibility"])
    op.create_index("ix_stories_owner_id", "stories", ["owner_id"])

    op.create_table(
        "story_slides",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("story_id", sa.String(length=36), sa.ForeignKey("stories.id"), nullable=False),
        sa.Column("visualization_id", sa.String(length=36), sa.ForeignKey("visualizations.id"), nullable=False),
        sa.Column("sort_order", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("headline", sa.String(length=200), nullable=False),
        sa.Column("caption", sa.Text(), nullable=True),
        sa.Column("timeline_t", sa.Float(), nullable=False, server_default="1.0"),
        sa.Column("autoplay", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("config_overrides_json", sa.JSON(), nullable=False),
    )
    op.create_index("ix_story_slides_story_id", "story_slides", ["story_id"])
    op.create_index("ix_story_slides_visualization_id", "story_slides", ["visualization_id"])
    op.create_index("ix_story_slides_sort_order", "story_slides", ["sort_order"])

    with op.batch_alter_table("visualizations") as batch_op:
        batch_op.add_column(sa.Column("visibility", sa.String(length=24), nullable=False, server_default="public"))
        batch_op.add_column(sa.Column("forked_from_id", sa.String(length=36), nullable=True))
        batch_op.add_column(sa.Column("allow_embed", sa.Boolean(), nullable=False, server_default=sa.true()))
        batch_op.create_foreign_key(
            "fk_visualizations_forked_from_id",
            "visualizations",
            ["forked_from_id"],
            ["id"],
        )
        batch_op.create_index("ix_visualizations_visibility", ["visibility"])
        batch_op.create_index("ix_visualizations_forked_from_id", ["forked_from_id"])


def downgrade() -> None:
    with op.batch_alter_table("visualizations") as batch_op:
        batch_op.drop_index("ix_visualizations_forked_from_id")
        batch_op.drop_index("ix_visualizations_visibility")
        batch_op.drop_constraint("fk_visualizations_forked_from_id", type_="foreignkey")
        batch_op.drop_column("allow_embed")
        batch_op.drop_column("forked_from_id")
        batch_op.drop_column("visibility")

    op.drop_table("story_slides")
    op.drop_table("stories")
    op.drop_table("sessions")
    op.drop_table("users")
