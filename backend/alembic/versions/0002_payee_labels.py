"""add payee_labels table and seed Uncategorised category

Revision ID: 0002_payee_labels
Revises: 0001_initial_schema
Create Date: 2026-12-26
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = "0002_payee_labels"
down_revision: Union[str, Sequence[str], None] = "0001_initial_schema"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "payee_labels",
        sa.Column("id", sa.Integer(), primary_key=True, nullable=False),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("pattern", sa.String(length=120), nullable=False),
        sa.Column("category_id", sa.Integer(), sa.ForeignKey("categories.id", ondelete="CASCADE"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("user_id", "pattern", name="uq_payee_labels_user_pattern"),
    )
    op.create_index("ix_payee_labels_id", "payee_labels", ["id"])
    op.create_index("ix_payee_labels_user_id", "payee_labels", ["user_id"])

    op.execute(
        "INSERT INTO categories (name) VALUES ('Uncategorised') ON CONFLICT (name) DO NOTHING"
    )


def downgrade() -> None:
    op.drop_index("ix_payee_labels_user_id", table_name="payee_labels")
    op.drop_index("ix_payee_labels_id", table_name="payee_labels")
    op.drop_table("payee_labels")
    op.execute("DELETE FROM categories WHERE name = 'Uncategorised'")
