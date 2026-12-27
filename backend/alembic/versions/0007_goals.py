"""add goals table

Revision ID: 0007_goals
Revises: 0006_profile_and_debts
Create Date: 2026-12-27
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = "0007_goals"
down_revision: Union[str, Sequence[str], None] = "0006_profile_and_debts"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "goals",
        sa.Column("id", sa.Integer(), primary_key=True, nullable=False),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("name", sa.String(length=160), nullable=False),
        sa.Column("target_paise", sa.BigInteger(), nullable=False),
        sa.Column("target_date", sa.Date(), nullable=False),
        sa.Column("priority", sa.Integer(), nullable=False, server_default="2"),
        sa.Column("saved_paise", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column("inflation_bps", sa.Integer(), nullable=False, server_default="600"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("target_paise > 0", name="ck_goals_target_positive"),
        sa.CheckConstraint("saved_paise >= 0", name="ck_goals_saved_non_negative"),
        sa.CheckConstraint("priority IN (1, 2, 3)", name="ck_goals_priority"),
        sa.CheckConstraint("inflation_bps >= 0", name="ck_goals_inflation_non_negative"),
    )
    op.create_index("ix_goals_id", "goals", ["id"])
    op.create_index("ix_goals_user_id", "goals", ["user_id"])


def downgrade() -> None:
    op.drop_index("ix_goals_user_id", table_name="goals")
    op.drop_index("ix_goals_id", table_name="goals")
    op.drop_table("goals")
