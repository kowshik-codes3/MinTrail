"""add holdings table

Revision ID: 0008_holdings
Revises: 0007_goals
Create Date: 2026-12-27
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = "0008_holdings"
down_revision: Union[str, Sequence[str], None] = "0007_goals"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "holdings",
        sa.Column("id", sa.Integer(), primary_key=True, nullable=False),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("goal_id", sa.Integer(), sa.ForeignKey("goals.id", ondelete="SET NULL"), nullable=True),
        sa.Column("name", sa.String(length=200), nullable=False),
        sa.Column("holding_type", sa.String(length=20), nullable=False, server_default="Other"),
        sa.Column("value_paise", sa.BigInteger(), nullable=False),
        sa.Column("source", sa.String(length=20), nullable=False, server_default="manual"),
        sa.Column("as_of_date", sa.Date(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("value_paise > 0", name="ck_holdings_value_positive"),
        sa.CheckConstraint("holding_type IN ('MF', 'Stock', 'FD', 'PF', 'Gold', 'Other')", name="ck_holdings_type"),
        sa.CheckConstraint("source IN ('cas', 'manual')", name="ck_holdings_source"),
    )
    op.create_index("ix_holdings_id", "holdings", ["id"])
    op.create_index("ix_holdings_user_id", "holdings", ["user_id"])
    op.create_index("ix_holdings_goal_id", "holdings", ["goal_id"])


def downgrade() -> None:
    op.drop_index("ix_holdings_goal_id", table_name="holdings")
    op.drop_index("ix_holdings_user_id", table_name="holdings")
    op.drop_index("ix_holdings_id", table_name="holdings")
    op.drop_table("holdings")
