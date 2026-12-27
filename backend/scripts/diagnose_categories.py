"""
Read-only diagnostic script for Mintrail transaction categorisation.

Masks digits, emails, UPI IDs, account numbers, bank names, and payee/person
names so no personal details are printed. Prints only aggregate counts and the
20 most common masked narration patterns.

Run from backend/:
    .\venv\Scripts\python.exe scripts\diagnose_categories.py
"""
from __future__ import annotations

import re
import sys
from collections import Counter
from pathlib import Path

# Allow running directly as `python scripts/diagnose_categories.py`
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from sqlalchemy import select
from sqlalchemy.orm import joinedload

from app.core.database import SessionLocal
from app.models.transaction import Transaction
from app.services.statement_pipeline import KEYWORD_CATEGORY_RULES

EMAIL_RE = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
UPI_ID_RE = re.compile(r"[A-Za-z0-9._-]+@[A-Za-z0-9.-]+")
DIGITS_RE = re.compile(r"\d+")
BANK_CODE_RE = re.compile(r"^[A-Z]{4}$")

SAFE_STRUCTURAL_TOKENS = {
    "upi",
    "p2a",
    "p2m",
    "p2v",
    "neft",
    "imps",
    "rtgs",
    "atm",
    "pos",
    "ach",
    "nach",
    "emi",
    "int",
    "pd",
    "int.pd",
    "int.coll",
    "sb",
    "pay",
    "pay vi",
    "paymen",
    "payment",
    "paid via",
    "sent usi",
    "mandate",
    "mandatee",
    "refund",
    "refund f",
    "verifi",
    "comple",
    "db",
    "cr",
    "dr",
    "salary",
    "payroll",
    "charges",
    "charge",
    "fee",
}


def mask_upi_parts(parts: list[str]) -> str:
    masked: list[str] = []
    for idx, raw_part in enumerate(parts):
        part = re.sub(r"\s+", " ", raw_part).strip()
        if not part:
            masked.append("")
            continue
        low = part.lower()
        if idx == 0:
            masked.append("UPI")
        elif idx == 1 and low in ("p2a", "p2m", "p2v"):
            masked.append(part.upper())
        elif idx == 2:
            masked.append("<UTR>")
        elif idx == 3:
            # Always mask person / merchant name slot
            masked.append("<PAYEE>")
        elif "@" in part:
            masked.append("<UPI_ID>")
        elif "bank" in low or "paym" in low or "nsdl" in low or BANK_CODE_RE.match(part):
            masked.append("<BANK>")
        elif low in SAFE_STRUCTURAL_TOKENS:
            masked.append(low.upper())
        elif DIGITS_RE.search(part):
            masked.append("<NUM>")
        else:
            # Mask any free-text note/comment to avoid leaking names
            masked.append("<NOTE>")
    return "/".join(masked)


def mask_description(raw: str) -> str:
    text = re.sub(r"\s+", " ", raw.strip())
    if text.upper().startswith("UPI/"):
        return mask_upi_parts(text.split("/"))

    text = EMAIL_RE.sub("<EMAIL>", text)
    text = UPI_ID_RE.sub("<UPI_ID>", text)

    if text.upper().startswith("SB:"):
        return "SB:<ACCT>:" + DIGITS_RE.sub("<NUM>", ":".join(text.split(":")[2:]))

    # Generic fallback: keep only known channel/structural words and mask everything else
    tokens = text.split()
    out: list[str] = []
    for tok in tokens:
        clean = re.sub(r"[^A-Za-z0-9.:/-]", "", tok)
        if clean.lower() in SAFE_STRUCTURAL_TOKENS:
            out.append(clean.upper())
        elif DIGITS_RE.search(clean):
            out.append("<NUM>")
        else:
            out.append("<WORD>")
    return " ".join(out)[:80]


def main() -> None:
    if SessionLocal is None:
        raise SystemExit("DATABASE_URL is not configured.")

    all_keywords = {kw for kws, _ in KEYWORD_CATEGORY_RULES for kw in kws}

    with SessionLocal() as db:
        rows = (
            db.execute(select(Transaction).options(joinedload(Transaction.category)))
            .scalars()
            .all()
        )

    total = len(rows)
    if total == 0:
        print("No transactions found.")
        return

    by_category: Counter[str] = Counter()
    by_direction: Counter[str] = Counter()
    pattern_total: Counter[str] = Counter()
    pattern_uncat: Counter[str] = Counter()
    uncat_count = 0
    uncat_with_no_keyword = 0
    upi_uncat = 0

    for tx in rows:
        cat_name = tx.category.name if tx.category else "Uncategorised"
        by_category[cat_name] += 1
        by_direction[tx.direction] += 1

        masked = mask_description(tx.description)
        pattern_total[masked] += 1

        if cat_name == "Uncategorised":
            uncat_count += 1
            pattern_uncat[masked] += 1
            low_desc = tx.description.lower()
            if tx.description.upper().startswith("UPI/"):
                upi_uncat += 1
            if not any(kw in low_desc for kw in all_keywords):
                uncat_with_no_keyword += 1

    cat_count = total - uncat_count
    print("=== Mintrail Categorisation Diagnostic (Read-Only, Masked) ===")
    print(f"Total transactions : {total}")
    print(f"Categorised        : {cat_count} ({cat_count / total * 100:.1f}%)")
    print(f"Uncategorised      : {uncat_count} ({uncat_count / total * 100:.1f}%)")
    print(f"  - UPI uncat      : {upi_uncat}")
    print(f"  - No keyword hit : {uncat_with_no_keyword}")
    print("\nBy direction:")
    for direction, count in by_direction.most_common():
        print(f"  {direction:<8} : {count}")

    print("\nBy category:")
    for cat, count in by_category.most_common():
        print(f"  {cat:<15} : {count}")

    print("\nTop 20 masked narration patterns (total | uncat):")
    for idx, (pat, cnt) in enumerate(pattern_total.most_common(20), start=1):
        print(f"  {idx:>2}. [{cnt:>3} | {pattern_uncat[pat]:>3}] {pat}")


if __name__ == "__main__":
    main()
