"""add user_profiles and debts tables

Revision ID: 0006_profile_and_debts
Revises: 0005_commitments
Create Date: 2026-12-27
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = "0006_profile_and_debts"
down_revision: Union[str, Sequence[str], None] = "0005_commitments"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "user_profiles",
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True, nullable=False),
        sa.Column("monthly_salary_paise", sa.BigInteger(), nullable=True),
        sa.Column("dependents", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("has_health_insurance", sa.Boolean(), nullable=False, server_default="false"),
        sa.Column("has_term_insurance", sa.Boolean(), nullable=False, server_default="false"),
        sa.Column("current_savings_paise", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column("risk_level", sa.String(length=16), nullable=False, server_default="medium"),
        sa.Column("emergency_months", sa.Integer(), nullable=False, server_default="6"),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("risk_level IN ('low', 'medium', 'high')", name="ck_user_profiles_risk_level"),
        sa.CheckConstraint("emergency_months >= 1 AND emergency_months <= 24", name="ck_user_profiles_emergency_months"),
        sa.CheckConstraint("dependents >= 0", name="ck_user_profiles_dependents"),
    )

    op.create_table(
        "debts",
        sa.Column("id", sa.Integer(), primary_key=True, nullable=False),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("balance_paise", sa.BigInteger(), nullable=False),
        sa.Column("annual_rate_bps", sa.Integer(), nullable=False),
        sa.Column("emi_paise", sa.BigInteger(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("balance_paise > 0", name="ck_debts_balance_positive"),
        sa.CheckConstraint("emi_paise > 0", name="ck_debts_emi_positive"),
        sa.CheckConstraint("annual_rate_bps >= 0", name="ck_debts_rate_non_negative"),
    )
    op.create_index("ix_debts_id", "debts", ["id"])
    op.create_index("ix_debts_user_id", "debts", ["user_id"])


def downgrade() -> None:
    op.drop_index("ix_debts_user_id", table_name="debts")
    op.drop_index("ix_debts_id", table_name="debts")
    op.drop_table("debts")
    op.drop_table("user_profiles")
