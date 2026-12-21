"""Add event participants and preserve existing voting history."""

from collections.abc import Sequence

from alembic import op
import sqlalchemy as sa

revision: str = "20261221_0700"
down_revision: str | None = "20260822_2100"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "event_users",
        sa.Column("event_id", sa.BigInteger(), nullable=False),
        sa.Column("user_id", sa.BigInteger(), nullable=False),
        sa.ForeignKeyConstraint(["event_id"], ["events.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("event_id", "user_id"),
    )
    op.create_index("ix_event_users_user_id", "event_users", ["user_id"])
    op.execute("""
        INSERT INTO event_users (event_id, user_id)
        SELECT DISTINCT songs.event_id, opinions.user_id
        FROM opinions JOIN songs ON songs.id = opinions.song_id
        WHERE songs.event_id IS NOT NULL
    """)


def downgrade() -> None:
    op.drop_index("ix_event_users_user_id", table_name="event_users")
    op.drop_table("event_users")
