"""
Idempotent backfill script: parses existing transaction descriptions into
upi_type, payee_name, payee_key, note_hint, is_mandate, reference_no, and
re-categorises non-manual rows without overwriting manual choices.

Prints ONLY aggregate counts (no personal descriptions, names, or IDs).
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from sqlalchemy import or_, select
from sqlalchemy.orm import joinedload

from app.core.database import SessionLocal
from app.models.category import Category
from app.models.transaction import Transaction
from app.models.user import User
from app.routers.imports import load_user_labels
from app.services.narration_parser import parse_narration
from app.services.statement_pipeline import DEFAULT_UNCATEGORISED, categorise_narration


def main() -> None:
    if SessionLocal is None:
        raise SystemExit("DATABASE_URL is not configured.")

    with SessionLocal() as db:
        users = db.execute(select(User)).scalars().all()
        for user in users:
            user_labels = load_user_labels(db, user.id)
            categories_map = {
                cat.name: cat.id
                for cat in db.execute(
                    select(Category).where(or_(Category.user_id.is_(None), Category.user_id == user.id))
                ).scalars().all()
            }
            uncat_id = categories_map.get(DEFAULT_UNCATEGORISED)

            txs = (
                db.execute(
                    select(Transaction)
                    .options(joinedload(Transaction.category))
                    .where(Transaction.user_id == user.id)
                )
                .scalars()
                .all()
            )
            total = len(txs)
            before_cat = sum(
                1 for tx in txs if tx.category is not None and tx.category.name != DEFAULT_UNCATEGORISED
            )
            before_uncat = total - before_cat

            for tx in txs:
                parsed = parse_narration(tx.description, existing_ref=tx.reference_no)
                tx.upi_type = parsed.upi_type
                tx.payee_name = parsed.payee_name
                tx.payee_key = parsed.payee_key
                tx.note_hint = parsed.note_hint
                tx.is_mandate = parsed.is_mandate
                if not tx.reference_no and parsed.reference_no:
                    tx.reference_no = parsed.reference_no

                # Protect existing manual choices (any previously non-Uncategorised row stays manual)
                if tx.category_source == "manual":
                    continue
                if tx.category is not None and tx.category.name != DEFAULT_UNCATEGORISED and tx.category_source == "default":
                    tx.category_source = "manual"
                    continue

                cat_name, cat_source = categorise_narration(parsed, tx.direction, user_labels)
                new_cat_id = categories_map.get(cat_name, uncat_id)
                tx.category_id = new_cat_id
                tx.category_source = cat_source

            db.commit()

            after_cat = sum(
                1 for tx in txs if tx.category_id is not None and tx.category_id != uncat_id
            )
            after_uncat = total - after_cat
            distinct_uncat = len({
                (tx.payee_key or "UNKNOWN", tx.direction)
                for tx in txs
                if tx.category_id is None or tx.category_id == uncat_id
            })

            print(f"User #{user.id}: total={total}")
            print(f"  Before: categorised={before_cat}, uncategorised={before_uncat}")
            print(f"  After : categorised={after_cat}, uncategorised={after_uncat}")
            print(f"  Distinct uncategorised payees: {distinct_uncat}")


if __name__ == "__main__":
    main()
