from __future__ import annotations

import csv
import io
import re
from dataclasses import dataclass
from datetime import date, datetime
from decimal import Decimal, InvalidOperation
from typing import Any

import pandas as pd

MAX_FILE_BYTES = 10 * 1024 * 1024  # 10 MB
MAX_ROWS = 5_000

SUPPORTED_EXTENSIONS = (".csv", ".xlsx")
UNSUPPORTED_EXTENSIONS = (".xls", ".pdf")


class StatementParseError(ValueError):
    """Raised when an uploaded bank statement cannot be parsed."""


@dataclass(frozen=True)
class ColumnMapping:
    date: str | None = None
    description: str | None = None
    debit: str | None = None
    credit: str | None = None
    amount: str | None = None
    balance: str | None = None
    reference: str | None = None

    def to_dict(self) -> dict[str, str | None]:
        return {
            "date": self.date,
            "description": self.description,
            "debit": self.debit,
            "credit": self.credit,
            "amount": self.amount,
            "balance": self.balance,
            "reference": self.reference,
        }


@dataclass(frozen=True)
class ParsedStatement:
    headers: list[str]
    guessed_mapping: ColumnMapping
    active_mapping: ColumnMapping
    raw_rows: list[dict[str, str]]
    header_row_index: int


HEADER_KEYWORDS: dict[str, tuple[str, ...]] = {
    "date": ("txn date", "tran date", "transaction date", "value date", "posting date", "date"),
    "description": ("description", "narration", "particulars", "remarks", "details", "payee"),
    "debit": ("debit", "withdrawal", "dr", "paid out", "debit amount"),
    "credit": ("credit", "deposit", "cr", "paid in", "credit amount"),
    "amount": ("amount", "txn amount", "transaction amount"),
    "balance": ("closing balance", "running balance", "available balance", "balance", "bal"),
    "reference": ("chq./ref.no.", "ref no", "chqno", "reference", "utr", "cheque", "chq", "txn id", "ref"),
}


def validate_file_meta(filename: str, size_bytes: int) -> str:
    lower = (filename or "").lower().strip()
    if any(lower.endswith(ext) for ext in UNSUPPORTED_EXTENSIONS):
        ext = ".pdf" if lower.endswith(".pdf") else ".xls"
        raise StatementParseError(f"{ext.upper()} files are not supported yet. Please upload a CSV or XLSX file.")
    if not any(lower.endswith(ext) for ext in SUPPORTED_EXTENSIONS):
        raise StatementParseError("Unsupported file format. Please upload a CSV or XLSX file.")
    if size_bytes <= 0:
        raise StatementParseError("The uploaded file is empty.")
    if size_bytes > MAX_FILE_BYTES:
        raise StatementParseError("File exceeds the 10 MB limit.")
    return ".xlsx" if lower.endswith(".xlsx") else ".csv"


def _normalize_header(text: str) -> str:
    return re.sub(r"\s+", " ", text.strip().lower())


def _cell_str(value: Any) -> str:
    if value is None:
        return ""
    if isinstance(value, float) and pd.isna(value):
        return ""
    if isinstance(value, datetime):
        return value.strftime("%d/%m/%Y")
    if isinstance(value, date):
        return value.strftime("%d/%m/%Y")
    text = str(value).strip()
    if text.lower() in ("nan", "none", "nat"):
        return ""
    return text


def _read_grid(content: bytes, ext: str) -> list[list[str]]:
    if ext == ".csv":
        decoded = None
        for encoding in ("utf-8-sig", "utf-8", "cp1252", "latin-1"):
            try:
                decoded = content.decode(encoding)
                break
            except UnicodeDecodeError:
                continue
        if decoded is None:
            raise StatementParseError("Could not decode the CSV file.")
        reader = csv.reader(io.StringIO(decoded))
        return [[_cell_str(cell) for cell in row] for row in reader]

    # XLSX read strictly from memory
    try:
        df = pd.read_excel(io.BytesIO(content), header=None, dtype=object, engine="openpyxl")
    except Exception as exc:
        raise StatementParseError("Could not read the XLSX file.") from exc
    return [[_cell_str(cell) for cell in row] for row in df.values.tolist()]


def _score_header_row(row: list[str]) -> int:
    non_empty = [c for c in row if c.strip()]
    if len(non_empty) < 3:
        return 0
    matched_fields: set[str] = set()
    for cell in non_empty:
        norm = _normalize_header(cell)
        for field, keywords in HEADER_KEYWORDS.items():
            if field in matched_fields:
                continue
            if any(norm == kw or kw in norm for kw in keywords):
                matched_fields.add(field)
                break
    score = len(matched_fields)
    if "date" in matched_fields:
        score += 2
    if "debit" in matched_fields or "credit" in matched_fields or "amount" in matched_fields:
        score += 2
    return score


def detect_header_row(grid: list[list[str]], expected_headers: set[str] | None = None) -> int:
    scan_limit = min(len(grid), 50)
    if expected_headers:
        expected_norm = {_normalize_header(h) for h in expected_headers if h}
        for idx in range(scan_limit):
            row_norm = {_normalize_header(c) for c in grid[idx] if c.strip()}
            if expected_norm and expected_norm.issubset(row_norm):
                return idx
    best_idx = 0
    best_score = 0
    for idx in range(scan_limit):
        score = _score_header_row(grid[idx])
        if score > best_score:
            best_score = score
            best_idx = idx
    if best_score < 3:
        raise StatementParseError("Could not detect a transaction header row in this file.")
    return best_idx


def _make_unique_headers(row: list[str]) -> list[str]:
    seen: dict[str, int] = {}
    headers: list[str] = []
    for idx, cell in enumerate(row):
        base = cell.strip() or f"Column {idx + 1}"
        count = seen.get(base, 0)
        seen[base] = count + 1
        headers.append(base if count == 0 else f"{base} ({count + 1})")
    return headers


def guess_columns(headers: list[str]) -> ColumnMapping:
    normalized = [(h, _normalize_header(h)) for h in headers]
    used: set[str] = set()

    def pick(keywords: tuple[str, ...]) -> str | None:
        # Exact matches first, then substring matches
        for original, norm in normalized:
            if original in used:
                continue
            if norm in keywords:
                used.add(original)
                return original
        for original, norm in normalized:
            if original in used:
                continue
            if any(kw in norm for kw in keywords):
                used.add(original)
                return original
        return None

    date_col = pick(HEADER_KEYWORDS["date"])
    desc_col = pick(HEADER_KEYWORDS["description"])
    debit_col = pick(HEADER_KEYWORDS["debit"])
    credit_col = pick(HEADER_KEYWORDS["credit"])
    amount_col = None if (debit_col or credit_col) else pick(HEADER_KEYWORDS["amount"])
    balance_col = pick(HEADER_KEYWORDS["balance"])
    ref_col = pick(HEADER_KEYWORDS["reference"])

    return ColumnMapping(
        date=date_col,
        description=desc_col,
        debit=debit_col,
        credit=credit_col,
        amount=amount_col,
        balance=balance_col,
        reference=ref_col,
    )


def parse_indian_date(raw: str) -> date | None:
    text = raw.strip()
    if not text:
        return None
    # Strip trailing time portion if present
    text_no_time = re.split(r"[ T]\d{1,2}:\d{2}", text)[0].strip()
    formats = (
        "%d/%m/%Y",
        "%d-%m-%Y",
        "%d/%m/%y",
        "%d-%m-%y",
        "%d %b %Y",
        "%d-%b-%Y",
        "%d %B %Y",
        "%d-%b-%y",
        "%Y-%m-%d",
        "%Y/%m/%d",
    )
    for fmt in formats:
        try:
            return datetime.strptime(text_no_time, fmt).date()
        except ValueError:
            continue
    return None


def parse_amount_to_paise(raw: str) -> tuple[int, str | None] | None:
    """
    Parse an Indian-formatted monetary string into (signed_paise, dr_cr_hint)
    using Decimal so there is zero floating-point error.
    Returns None if empty. Raises StatementParseError if non-empty and unparseable.
    """
    text = raw.strip()
    if not text or text in ("-", "--", "NA", "N/A", "nil"):
        return None

    hint: str | None = None
    upper = text.upper()
    if upper.endswith("CR"):
        hint = "credit"
        text = text[:-2].strip()
    elif upper.endswith("DR"):
        hint = "debit"
        text = text[:-2].strip()

    negative = False
    if text.startswith("(") and text.endswith(")"):
        negative = True
        text = text[1:-1].strip()

    cleaned = re.sub(r"[₹Rs\.,\s]", lambda m: "." if m.group(0) == "." else "", text)
    # Remove literal "INR" or "Rs" remnants safely
    cleaned = re.sub(r"(?i)inr|rs", "", cleaned).strip()
    if cleaned.startswith("-"):
        negative = True
        cleaned = cleaned[1:].strip()
    elif cleaned.startswith("+"):
        cleaned = cleaned[1:].strip()

    if not cleaned:
        return None

    try:
        dec = Decimal(cleaned)
    except InvalidOperation as exc:
        raise StatementParseError(f"Invalid amount value: {raw!r}") from exc

    paise_dec = (dec * 100).quantize(Decimal("1"))
    paise = int(paise_dec)
    if negative:
        paise = -abs(paise)
    return paise, hint


def _is_footer_or_summary_row(row_dict: dict[str, str], mapping: ColumnMapping) -> bool:
    if not mapping.date:
        return False
    date_val = row_dict.get(mapping.date, "").strip()
    if not date_val:
        return True
    if parse_indian_date(date_val) is None:
        return True
    desc_val = row_dict.get(mapping.description, "").strip().lower() if mapping.description else ""
    if any(marker in desc_val for marker in ("opening balance", "closing balance", "total", "statement summary", "generated on")):
        if not (mapping.debit and row_dict.get(mapping.debit, "").strip()) and not (mapping.credit and row_dict.get(mapping.credit, "").strip()):
            return True
    return False


def parse_statement_file(
    filename: str,
    content: bytes,
    override_mapping: ColumnMapping | None = None,
) -> ParsedStatement:
    ext = validate_file_meta(filename, len(content))
    grid = _read_grid(content, ext)
    if not grid:
        raise StatementParseError("The uploaded file contains no rows.")

    expected = (
        {v for v in override_mapping.to_dict().values() if v}
        if override_mapping is not None
        else None
    )
    header_idx = detect_header_row(grid, expected_headers=expected)
    headers = _make_unique_headers(grid[header_idx])
    guessed = guess_columns(headers)
    active = override_mapping if override_mapping is not None else guessed

    data_rows: list[dict[str, str]] = []
    for raw_row in grid[header_idx + 1 :]:
        if not any(cell.strip() for cell in raw_row):
            continue
        padded = raw_row + [""] * max(0, len(headers) - len(raw_row))
        row_dict = {headers[i]: padded[i] for i in range(len(headers))}
        if _is_footer_or_summary_row(row_dict, active):
            continue
        # If a data row has more columns than the header (e.g. an unquoted comma
        # inside Particulars), don't silently shift DR into CR.
        if len(raw_row) > len(headers) and any(c.strip() for c in raw_row[len(headers) :]):
            extra = len(raw_row) - len(headers)
            desc_idx = headers.index(active.description) if active.description in headers else -1
            if desc_idx >= 0 and len(raw_row) > desc_idx + extra:
                merged_desc = ",".join(raw_row[desc_idx : desc_idx + extra + 1])
                repaired = raw_row[:desc_idx] + [merged_desc] + raw_row[desc_idx + extra + 1 :]
                row_dict = {headers[i]: repaired[i] for i in range(len(headers))}
        data_rows.append(row_dict)
        if len(data_rows) > MAX_ROWS:
            raise StatementParseError(f"File exceeds the maximum of {MAX_ROWS:,} transaction rows.")

    return ParsedStatement(
        headers=headers,
        guessed_mapping=guessed,
        active_mapping=active,
        raw_rows=data_rows,
        header_row_index=header_idx,
    )
