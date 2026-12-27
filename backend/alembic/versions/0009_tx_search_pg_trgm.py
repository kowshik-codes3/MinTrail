"""enable pg_trgm and add transaction search indexes

Revision ID: 0009_tx_search_pg_trgm
Revises: 0008_holdings
Create Date: 2026-12-27
"""
from typing import Sequence, Union
from alembic import op

revision: str = "0009_tx_search_pg_trgm"
down_revision: Union[str, Sequence[str], None] = "0008_holdings"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "postgresql":
        op.execute("CREATE EXTENSION IF NOT EXISTS pg_trgm")
        op.execute(
            "CREATE INDEX IF NOT EXISTS ix_tx_payee_name_trgm "
            "ON transactions USING gin (payee_name gin_trgm_ops)"
        )
        op.execute(
            "CREATE INDEX IF NOT EXISTS ix_tx_payee_key_trgm "
            "ON transactions USING gin (payee_key gin_trgm_ops)"
        )
        op.execute(
            "CREATE INDEX IF NOT EXISTS ix_tx_description_trgm "
            "ON transactions USING gin (description gin_trgm_ops)"
        )
        op.execute(
            "CREATE INDEX IF NOT EXISTS ix_tx_note_hint_trgm "
            "ON transactions USING gin (note_hint gin_trgm_ops)"
        )
        op.execute(
            "CREATE INDEX IF NOT EXISTS ix_tx_reference_no_trgm "
            "ON transactions USING gin (reference_no gin_trgm_ops)"
        )
        op.execute(
            "CREATE INDEX IF NOT EXISTS ix_categories_name_trgm "
            "ON categories USING gin (name gin_trgm_ops)"
        )
        op.execute(
            "CREATE INDEX IF NOT EXISTS ix_tx_user_date_id "
            "ON transactions (user_id, date DESC, id DESC)"
        )
        op.execute(
            "CREATE INDEX IF NOT EXISTS ix_tx_user_dir_amount "
            "ON transactions (user_id, direction, amount_paise)"
        )


def downgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "postgresql":
        op.execute("DROP INDEX IF EXISTS ix_tx_user_dir_amount")
        op.execute("DROP INDEX IF EXISTS ix_tx_user_date_id")
        op.execute("DROP INDEX IF EXISTS ix_categories_name_trgm")
        op.execute("DROP INDEX IF EXISTS ix_tx_reference_no_trgm")
        op.execute("DROP INDEX IF EXISTS ix_tx_note_hint_trgm")
        op.execute("DROP INDEX IF EXISTS ix_tx_description_trgm")
        op.execute("DROP INDEX IF EXISTS ix_tx_payee_key_trgm")
        op.execute("DROP INDEX IF EXISTS ix_tx_payee_name_trgm")
