"""add upi fields, category spending flag, and direction-scoped payee labels

Revision ID: 0003_upi_and_categories
Revises: 0002_payee_labels
Create Date: 2026-12-27
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = "0003_upi_and_categories"
down_revision: Union[str, Sequence[str], None] = "0002_payee_labels"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

NON_SPENDING_SEED = ("Interest", "Transfer", "Person", "Investment")


def upgrade() -> None:
    # categories: counts_as_spending + optional user_id for custom categories
    op.add_column(
        "categories",
        sa.Column("counts_as_spending", sa.Boolean(), nullable=False, server_default="true"),
    )
    op.add_column(
        "categories",
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=True),
    )
    op.create_index("ix_categories_user_id", "categories", ["user_id"])

    for cat_name in NON_SPENDING_SEED:
        op.execute(
            f"INSERT INTO categories (name, counts_as_spending) VALUES ('{cat_name}', false) "
            f"ON CONFLICT (name) DO UPDATE SET counts_as_spending = false"
        )
    # Salary is income, not spending
    op.execute("UPDATE categories SET counts_as_spending = false WHERE name = 'Salary'")

    # payee_labels: scope by direction as well
    op.add_column("payee_labels", sa.Column("direction", sa.String(length=10), nullable=True))
    op.drop_constraint("uq_payee_labels_user_pattern", "payee_labels", type_="unique")
    op.create_unique_constraint(
        "uq_payee_labels_user_pattern_direction",
        "payee_labels",
        ["user_id", "pattern", "direction"],
    )

    # transactions: parsed UPI fields + category_source
    op.add_column("transactions", sa.Column("upi_type", sa.String(length=8), nullable=True))
    op.add_column("transactions", sa.Column("payee_name", sa.String(length=200), nullable=True))
    op.add_column("transactions", sa.Column("payee_key", sa.String(length=120), nullable=True))
    op.add_column("transactions", sa.Column("note_hint", sa.String(length=120), nullable=True))
    op.add_column(
        "transactions",
        sa.Column("is_mandate", sa.Boolean(), nullable=False, server_default="false"),
    )
    op.add_column(
        "transactions",
        sa.Column("category_source", sa.String(length=20), nullable=False, server_default="default"),
    )
    op.create_index("ix_transactions_payee_key", "transactions", ["payee_key"])


def downgrade() -> None:
    op.drop_index("ix_transactions_payee_key", table_name="transactions")
    op.drop_column("transactions", "category_source")
    op.drop_column("transactions", "is_mandate")
    op.drop_column("transactions", "note_hint")
    op.drop_column("transactions", "payee_key")
    op.drop_column("transactions", "payee_name")
    op.drop_column("transactions", "upi_type")

    op.drop_constraint("uq_payee_labels_user_pattern_direction", "payee_labels", type_="unique")
    op.create_unique_constraint("uq_payee_labels_user_pattern", "payee_labels", ["user_id", "pattern"])
    op.drop_column("payee_labels", "direction")

    op.drop_index("ix_categories_user_id", table_name="categories")
    op.drop_column("categories", "user_id")
    op.drop_column("categories", "counts_as_spending")
    for cat_name in NON_SPENDING_SEED:
        op.execute(f"DELETE FROM categories WHERE name = '{cat_name}'")
