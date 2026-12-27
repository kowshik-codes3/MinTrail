"""add commitments table

Revision ID: 0005_commitments
Revises: 0004_budgets
Create Date: 2026-12-27
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = "0005_commitments"
down_revision: Union[str, Sequence[str], None] = "0004_budgets"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "commitments",
        sa.Column("id", sa.Integer(), primary_key=True, nullable=False),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("payee_key", sa.String(length=120), nullable=False),
        sa.Column("name", sa.String(length=200), nullable=False),
        sa.Column("type", sa.String(length=30), nullable=False, server_default="Other"),
        sa.Column("amount_paise", sa.BigInteger(), nullable=False),
        sa.Column("frequency", sa.String(length=20), nullable=False, server_default="monthly"),
        sa.Column("next_due_date", sa.Date(), nullable=False),
        sa.Column("anchor_day", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("status", sa.String(length=20), nullable=False, server_default="suggested"),
        sa.Column("confidence", sa.String(length=20), nullable=False, server_default="likely"),
        sa.Column("last_paid_date", sa.Date(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("user_id", "payee_key", name="uq_commitments_user_payee"),
        sa.CheckConstraint("amount_paise > 0", name="ck_commitments_amount_paise_positive"),
        sa.CheckConstraint("frequency IN ('weekly', 'monthly', 'quarterly', 'yearly')", name="ck_commitments_frequency"),
        sa.CheckConstraint("status IN ('suggested', 'confirmed', 'dismissed', 'ended')", name="ck_commitments_status"),
        sa.CheckConstraint("type IN ('Subscription', 'EMI', 'Rent', 'Insurance', 'SIP', 'Other')", name="ck_commitments_type"),
    )
    op.create_index("ix_commitments_id", "commitments", ["id"])
    op.create_index("ix_commitments_user_id", "commitments", ["user_id"])


def downgrade() -> None:
    op.drop_index("ix_commitments_user_id", table_name="commitments")
    op.drop_index("ix_commitments_id", table_name="commitments")
    op.drop_table("commitments")
