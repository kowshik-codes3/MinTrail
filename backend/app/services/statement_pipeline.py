from __future__ import annotations

import json
from collections import Counter
from dataclasses import dataclass
from datetime import date
from functools import lru_cache
from pathlib import Path

from app.services.narration_parser import ParsedNarration, make_payee_key, parse_narration
from app.services.statement_parser import (
    ColumnMapping,
    ParsedStatement,
    StatementParseError,
    parse_amount_to_paise,
    parse_indian_date,
    parse_statement_file,
)

DEFAULT_UNCATEGORISED = "Uncategorised"
MIN_PREFIX_LEN = 6

# Keyword rules checked against payee_name and note_hint (never for P2A)
KEYWORD_RULES: tuple[tuple[tuple[str, ...], str], ...] = (
    (("SALARY", "PAYROLL"), "Salary"),
    (("RENT", "HOUSING", "SOCIETY", "MAINTENANCE"), "Housing"),
    (("MART", "SUPERMARKET", "GROCER", "PROVISION", "DAIRY", "VEGETABLE", "FRESH"), "Groceries"),
    (("HOTEL", "BAKERY", "BAKES", "CAKE", "MESS", "BIRIYANI", "BRIYANI", "TIFFAN", "TIFFIN", "CAFE", "COFFEE", "RESTAURANT", "FOOD", "DINING", "FAST FOOD", "SNACKS"), "Dining"),
    (("MEDICAL", "PHARMACY", "PHARMA", "HOSPITAL", "CLINIC", "DENTAL", "HEALTH", "LABS"), "Health"),
    (("FUEL", "PETROL", "DIESEL", "METRO", "FASTAG", "TOLL", "RAILWAY", "CAB", "AUTO", "TRAVEL"), "Transport"),
    (("RECHARGE", "ELECTRICITY", "BROADBAND", "INTERNET", "GAS", "WATER BILL", "POWER"), "Utilities"),
    (("STORES", "STORE", "SHOPPING", "GARMENT", "TEXTILE", "FASHION", "PRINT"), "Shopping"),
)

# Backwards-compat alias for diagnose script
KEYWORD_CATEGORY_RULES = tuple(
    (tuple(k.lower() for k in kws), cat) for kws, cat in KEYWORD_RULES
)

MERCHANTS_FILE = Path(__file__).resolve().parents[1] / "data" / "merchants.json"


@lru_cache(maxsize=1)
def load_merchant_rules() -> tuple[tuple[str, str], ...]:
    """Load editable JSON list of (PAYEE_KEY_PATTERN, category) pairs, longest first."""
    if not MERCHANTS_FILE.exists():
        return ()
    raw = json.loads(MERCHANTS_FILE.read_text(encoding="utf-8"))
    pairs: list[tuple[str, str]] = []
    for category, patterns in raw.items():
        for pattern in patterns:
            key = make_payee_key(pattern)
            if key:
                pairs.append((key, category))
    pairs.sort(key=lambda item: len(item[0]), reverse=True)
    return tuple(pairs)


def _match_key_or_prefix(candidate: str, pattern: str) -> bool:
    if not candidate or not pattern:
        return False
    if candidate == pattern:
        return True
    # Allow prefix matching for cut-off payee names of 6+ characters
    if len(candidate) >= MIN_PREFIX_LEN and pattern.startswith(candidate):
        return True
    if len(pattern) >= MIN_PREFIX_LEN and candidate.startswith(pattern):
        return True
    return False


def normalize_payee_pattern(description: str) -> str:
    """Return the uppercase normalized payee_key used for saved labels."""
    return parse_narration(description).payee_key


def categorise_narration(
    parsed: ParsedNarration,
    direction: str,
    user_labels: dict[tuple[str, str | None], str],
    merchant_rules: tuple[tuple[str, str], ...] | None = None,
) -> tuple[str, str]:
    """
    Returns (category_name, category_source) strictly following:
      1. User's saved label for (payee_key, direction) [exact or >=6-char prefix]
      2. Interest lines (Int.Pd) -> Interest
      3. Editable merchant JSON [exact or >=6-char prefix]  (skipped for P2A)
      4. Keywords in payee_name or note_hint                (skipped for P2A)
      5. Otherwise Uncategorised

    P2A payees are NEVER auto-categorised as a transfer or a purchase.
    MANDATE alone never guesses a category.
    """
    payee_key = parsed.payee_key

    # 1. User's saved labels (exact match for direction first, then prefix >= 6 chars)
    if payee_key:
        for dir_key in (direction, None):
            exact = user_labels.get((payee_key, dir_key))
            if exact:
                return exact, "user_label"
        # Prefix match (>= 6 chars), longest pattern first
        label_items = sorted(user_labels.items(), key=lambda kv: len(kv[0][0]), reverse=True)
        for (pat, pat_dir), cat_name in label_items:
            if pat_dir is not None and pat_dir != direction:
                continue
            if _match_key_or_prefix(payee_key, pat):
                return cat_name, "user_label"

    # Explicit bank interest line (Int.Pd)
    if parsed.is_interest:
        return "Interest", "interest_rule"

    # Safety rule: never auto-categorise P2A payees
    if parsed.upi_type == "P2A":
        return DEFAULT_UNCATEGORISED, "default"

    # 2. Editable merchant JSON (matches payee_key and prefix >= 6 chars)
    rules = merchant_rules if merchant_rules is not None else load_merchant_rules()
    if payee_key:
        for merchant_pat, cat_name in rules:
            if _match_key_or_prefix(payee_key, merchant_pat):
                return cat_name, "merchant_rule"
        # Also allow substring match for brand names >= 4 chars inside legal company strings
        for merchant_pat, cat_name in rules:
            if len(merchant_pat) >= 4 and merchant_pat in payee_key:
                return cat_name, "merchant_rule"

    # 3. Keywords in payee_name or note_hint
    note_key = make_payee_key(parsed.note_hint) if parsed.note_hint else ""
    searchable = f" {payee_key} {note_key} "
    for keywords, cat_name in KEYWORD_RULES:
        for kw in keywords:
            if kw in searchable:
                return cat_name, "keyword_rule"

    # 4. Otherwise Uncategorised
    return DEFAULT_UNCATEGORISED, "default"


def categorise_description(
    description: str,
    user_labels: dict[str, str],
    direction: str = "debit",
) -> str:
    """Compatibility helper for simple callers/tests."""
    scoped: dict[tuple[str, str | None], str] = {
        (make_payee_key(k), None): v for k, v in user_labels.items()
    }
    parsed = parse_narration(description)
    category, _source = categorise_narration(parsed, direction, scoped)
    return category


@dataclass(frozen=True)
class NormalizedRow:
    row_number: int
    date: date
    description: str
    amount_paise: int
    direction: str  # "debit" | "credit"
    balance_paise: int | None
    reference_no: str | None
    category: str
    category_source: str = "default"
    upi_type: str | None = None
    payee_name: str = ""
    payee_key: str = ""
    note_hint: str | None = None
    is_mandate: bool = False
    balance_mismatch: bool = False
    is_duplicate: bool = False

    @property
    def status(self) -> str:
        if self.is_duplicate:
            return "duplicate"
        if self.balance_mismatch:
            return "flagged"
        return "new"


@dataclass(frozen=True)
class ExistingTxKey:
    date: date
    amount_paise: int
    direction: str
    reference_no: str | None
    balance_paise: int | None


@dataclass(frozen=True)
class PipelineResult:
    headers: list[str]
    guessed_mapping: ColumnMapping
    active_mapping: ColumnMapping
    rows: list[NormalizedRow]
    new_count: int
    duplicate_count: int
    flagged_count: int
    uncategorised_count: int


def _row_to_normalized(
    row_number: int,
    raw: dict[str, str],
    mapping: ColumnMapping,
    user_labels: dict[tuple[str, str | None], str],
) -> NormalizedRow | None:
    if not mapping.date or not mapping.description:
        raise StatementParseError("Date and Description columns must be mapped.")

    parsed_date = parse_indian_date(raw.get(mapping.date, ""))
    if parsed_date is None:
        return None

    description = raw.get(mapping.description, "").strip() or "Bank transaction"
    raw_ref = (raw.get(mapping.reference, "").strip() or None) if mapping.reference else None

    balance_paise: int | None = None
    if mapping.balance:
        bal_parsed = parse_amount_to_paise(raw.get(mapping.balance, ""))
        if bal_parsed is not None:
            balance_paise = bal_parsed[0]

    amount_paise = 0
    direction = ""

    if mapping.debit or mapping.credit:
        debit_parsed = parse_amount_to_paise(raw.get(mapping.debit, "")) if mapping.debit else None
        credit_parsed = parse_amount_to_paise(raw.get(mapping.credit, "")) if mapping.credit else None
        debit_val = abs(debit_parsed[0]) if debit_parsed is not None else 0
        credit_val = abs(credit_parsed[0]) if credit_parsed is not None else 0

        if credit_val > 0 and debit_val == 0:
            amount_paise = credit_val
            direction = "credit"
        elif debit_val > 0 and credit_val == 0:
            amount_paise = debit_val
            direction = "debit"
        elif debit_val > 0 and credit_val > 0:
            raise StatementParseError(f"Row {row_number} has both debit and credit values.")
        else:
            return None
    elif mapping.amount:
        amt_parsed = parse_amount_to_paise(raw.get(mapping.amount, ""))
        if amt_parsed is None or amt_parsed[0] == 0:
            return None
        signed_paise, hint = amt_parsed
        amount_paise = abs(signed_paise)
        if hint in ("debit", "credit"):
            direction = hint
        else:
            direction = "debit" if signed_paise < 0 else "credit"
    else:
        raise StatementParseError("Map either Debit/Credit columns or a single Amount column.")

    parsed_narr = parse_narration(description, existing_ref=raw_ref)
    category, cat_source = categorise_narration(parsed_narr, direction, user_labels)
    return NormalizedRow(
        row_number=row_number,
        date=parsed_date,
        description=description[:255],
        amount_paise=amount_paise,
        direction=direction,
        balance_paise=balance_paise,
        reference_no=parsed_narr.reference_no,
        category=category,
        category_source=cat_source,
        upi_type=parsed_narr.upi_type,
        payee_name=parsed_narr.payee_name,
        payee_key=parsed_narr.payee_key,
        note_hint=parsed_narr.note_hint,
        is_mandate=parsed_narr.is_mandate,
    )


def _is_newest_first(rows: list[NormalizedRow]) -> bool:
    if len(rows) < 2:
        return False
    asc = sum(1 for i in range(1, len(rows)) if rows[i].date > rows[i - 1].date)
    desc = sum(1 for i in range(1, len(rows)) if rows[i].date < rows[i - 1].date)
    if desc > asc:
        return True
    if asc > desc:
        return False
    mismatches_forward = _count_balance_mismatches(rows)
    mismatches_reverse = _count_balance_mismatches(list(reversed(rows)))
    return mismatches_reverse < mismatches_forward


def _count_balance_mismatches(ordered_rows: list[NormalizedRow]) -> int:
    mismatches = 0
    prev_balance: int | None = None
    for row in ordered_rows:
        if row.balance_paise is None:
            continue
        if prev_balance is not None:
            delta = row.amount_paise if row.direction == "credit" else -row.amount_paise
            if prev_balance + delta != row.balance_paise:
                mismatches += 1
        prev_balance = row.balance_paise
    return mismatches


def check_balances(rows: list[NormalizedRow]) -> list[NormalizedRow]:
    if len(rows) < 2:
        return rows
    newest_first = _is_newest_first(rows)
    ordered_indices = list(reversed(range(len(rows)))) if newest_first else list(range(len(rows)))

    mismatched_indices: set[int] = set()
    prev_balance: int | None = None
    for idx in ordered_indices:
        row = rows[idx]
        if row.balance_paise is None:
            continue
        if prev_balance is not None:
            delta = row.amount_paise if row.direction == "credit" else -row.amount_paise
            if prev_balance + delta != row.balance_paise:
                mismatched_indices.add(idx)
        prev_balance = row.balance_paise

    if not mismatched_indices:
        return rows
    return [
        NormalizedRow(**{**row.__dict__, "balance_mismatch": True}) if idx in mismatched_indices else row
        for idx, row in enumerate(rows)
    ]


def _dup_keys_for_row(
    row_date: date,
    amount_paise: int,
    direction: str,
    reference_no: str | None,
    balance_paise: int | None,
) -> tuple[str, tuple]:
    ref_norm = (reference_no or "").strip().upper()
    if ref_norm:
        return ("ref", (ref_norm, row_date, amount_paise, direction))
    if balance_paise is not None:
        return ("bal", (row_date, amount_paise, direction, balance_paise))
    return ("base", (row_date, amount_paise, direction))


def mark_duplicates(
    rows: list[NormalizedRow],
    existing: list[ExistingTxKey],
) -> list[NormalizedRow]:
    pool: Counter[tuple[str, tuple]] = Counter()
    for item in existing:
        pool[_dup_keys_for_row(item.date, item.amount_paise, item.direction, item.reference_no, item.balance_paise)] += 1

    result: list[NormalizedRow] = []
    for row in rows:
        key = _dup_keys_for_row(row.date, row.amount_paise, row.direction, row.reference_no, row.balance_paise)
        if pool[key] > 0:
            pool[key] -= 1
            result.append(NormalizedRow(**{**row.__dict__, "is_duplicate": True}))
        else:
            result.append(row)
    return result


def _swap_directions(rows: list[NormalizedRow]) -> list[NormalizedRow]:
    return [
        NormalizedRow(**{**r.__dict__, "direction": "credit" if r.direction == "debit" else "debit"})
        for r in rows
    ]


def _auto_fix_inverted_dr_cr(
    rows: list[NormalizedRow],
    mapping: ColumnMapping,
) -> tuple[list[NormalizedRow], ColumnMapping]:
    if len(rows) < 2 or not (mapping.debit and mapping.credit and mapping.balance):
        return rows, mapping

    rows_with_bal = sum(1 for r in rows if r.balance_paise is not None)
    if rows_with_bal < 2:
        return rows, mapping

    newest_first = _is_newest_first(rows)
    normal_seq = list(reversed(rows)) if newest_first else rows
    swapped_rows = _swap_directions(rows)
    swapped_seq = list(reversed(swapped_rows)) if newest_first else swapped_rows

    normal_mismatches = _count_balance_mismatches(normal_seq)
    swapped_mismatches = _count_balance_mismatches(swapped_seq)

    if normal_mismatches > 0 and swapped_mismatches < normal_mismatches:
        if swapped_mismatches == 0 or (swapped_mismatches * 2 < normal_mismatches and normal_mismatches >= rows_with_bal // 2):
            fixed_mapping = ColumnMapping(
                date=mapping.date,
                description=mapping.description,
                debit=mapping.credit,
                credit=mapping.debit,
                amount=mapping.amount,
                balance=mapping.balance,
                reference=mapping.reference,
            )
            return swapped_rows, fixed_mapping
    return rows, mapping


def _normalize_user_labels(
    user_labels: dict[str, str] | dict[tuple[str, str | None], str],
) -> dict[tuple[str, str | None], str]:
    normalized: dict[tuple[str, str | None], str] = {}
    for k, v in user_labels.items():
        if isinstance(k, tuple):
            normalized[(make_payee_key(k[0]), k[1])] = v
        else:
            normalized[(make_payee_key(k), None)] = v
    return normalized


def run_statement_pipeline(
    filename: str,
    content: bytes,
    existing: list[ExistingTxKey],
    user_labels: dict[str, str] | dict[tuple[str, str | None], str],
    override_mapping: ColumnMapping | None = None,
) -> PipelineResult:
    parsed: ParsedStatement = parse_statement_file(filename, content, override_mapping=override_mapping)
    scoped_labels = _normalize_user_labels(user_labels)

    normalized: list[NormalizedRow] = []
    for idx, raw in enumerate(parsed.raw_rows, start=1):
        row = _row_to_normalized(idx, raw, parsed.active_mapping, scoped_labels)
        if row is not None:
            normalized.append(row)

    active_mapping = parsed.active_mapping
    if override_mapping is None:
        normalized, active_mapping = _auto_fix_inverted_dr_cr(normalized, active_mapping)

    # Re-run direction-aware categorisation if DR/CR were auto-swapped
    if active_mapping != parsed.active_mapping:
        recategorised: list[NormalizedRow] = []
        for r in normalized:
            p = parse_narration(r.description, existing_ref=r.reference_no)
            cat, cat_src = categorise_narration(p, r.direction, scoped_labels)
            recategorised.append(NormalizedRow(**{**r.__dict__, "category": cat, "category_source": cat_src}))
        normalized = recategorised

    checked = check_balances(normalized)
    deduped = mark_duplicates(checked, existing)

    new_count = sum(1 for r in deduped if not r.is_duplicate)
    duplicate_count = sum(1 for r in deduped if r.is_duplicate)
    flagged_count = sum(1 for r in deduped if r.balance_mismatch)
    uncategorised_count = sum(1 for r in deduped if not r.is_duplicate and r.category == DEFAULT_UNCATEGORISED)

    return PipelineResult(
        headers=parsed.headers,
        guessed_mapping=parsed.guessed_mapping,
        active_mapping=active_mapping,
        rows=deduped,
        new_count=new_count,
        duplicate_count=duplicate_count,
        flagged_count=flagged_count,
        uncategorised_count=uncategorised_count,
    )
