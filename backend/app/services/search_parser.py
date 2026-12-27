from __future__ import annotations

import calendar
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta
from decimal import Decimal, InvalidOperation
import re
from zoneinfo import ZoneInfo

KOLKATA_TZ = ZoneInfo("Asia/Kolkata")

MONTH_NAMES: dict[str, int] = {
    "jan": 1, "january": 1,
    "feb": 2, "february": 2,
    "mar": 3, "march": 3,
    "apr": 4, "april": 4,
    "may": 5,
    "jun": 6, "june": 6,
    "jul": 7, "july": 7,
    "aug": 8, "august": 8,
    "sep": 9, "sept": 9, "september": 9,
    "oct": 10, "october": 10,
    "nov": 11, "november": 11,
    "dec": 12, "december": 12,
}

CATEGORY_ALIASES: dict[str, str] = {
    "food": "Dining",
    "foods": "Dining",
    "dining": "Dining",
    "restaurant": "Dining",
    "restaurants": "Dining",
    "cafe": "Dining",
    "grocery": "Groceries",
    "groceries": "Groceries",
    "transport": "Transport",
    "travel": "Transport",
    "commute": "Transport",
    "cab": "Transport",
    "fuel": "Transport",
    "petrol": "Transport",
    "utility": "Utilities",
    "utilities": "Utilities",
    "bill": "Utilities",
    "bills": "Utilities",
    "recharge": "Utilities",
    "electricity": "Utilities",
    "rent": "Housing",
    "housing": "Housing",
    "shop": "Shopping",
    "shopping": "Shopping",
    "health": "Health",
    "medical": "Health",
    "medicine": "Health",
    "medicines": "Health",
    "pharmacy": "Health",
    "meds": "Health",
    "salary": "Salary",
    "transfer": "Transfer",
    "transfers": "Transfer",
    "investment": "Investment",
    "investments": "Investment",
    "sip": "Investment",
    "interest": "Interest",
    "person": "Person",
    "people": "Person",
    "uncategorised": "Uncategorised",
    "uncategorized": "Uncategorised",
}

_AMOUNT_NUM = r"(?:₹|rs\.?|inr)?\s*([\d,]+(?:\.\d{1,2})?)"


def today_kolkata() -> date:
    return datetime.now(KOLKATA_TZ).date()


def _rupees_to_paise(raw: str) -> int | None:
    cleaned = raw.replace(",", "").strip()
    if not cleaned:
        return None
    try:
        value = Decimal(cleaned)
    except InvalidOperation:
        return None
    if value <= 0:
        return None
    paise = int((value * 100).to_integral_value())
    return paise


def _month_bounds(year: int, month: int) -> tuple[date, date]:
    last_day = calendar.monthrange(year, month)[1]
    return date(year, month, 1), date(year, month, last_day)


def _format_paise_short(paise: int) -> str:
    rupees = Decimal(paise) / Decimal(100)
    if rupees == int(rupees):
        return f"₹{int(rupees):,}"
    return f"₹{rupees:,.2f}"


def _format_date_label(start: date | None, end: date | None) -> str:
    if start and end:
        if start == end:
            return start.strftime("%d %b %Y")
        if start.day == 1 and end.day == calendar.monthrange(start.year, start.month)[1] and start.month == end.month and start.year == end.year:
            return start.strftime("%b %Y")
        return f"{start.strftime('%d %b %Y')} – {end.strftime('%d %b %Y')}"
    if start:
        return f"From {start.strftime('%d %b %Y')}"
    if end:
        return f"Until {end.strftime('%d %b %Y')}"
    return ""


@dataclass
class FilterChip:
    key: str
    label: str
    value: str


@dataclass
class ParsedSearchQuery:
    raw_query: str
    text: str
    date_from: date | None = None
    date_to: date | None = None
    amount_min_paise: int | None = None
    amount_max_paise: int | None = None
    direction: str | None = None
    category: str | None = None
    recurring: bool | None = None
    chips: list[FilterChip] = field(default_factory=list)


def _consume_span(text: str, start: int, end: int) -> str:
    return f"{text[:start]} {text[end:]}"


def parse_search_query(
    raw_query: str | None,
    *,
    available_categories: list[str] | None = None,
    today: date | None = None,
) -> ParsedSearchQuery:
    """Deterministically parse natural-language search phrases without an LLM."""
    raw = (raw_query or "").strip()
    if not raw:
        return ParsedSearchQuery(raw_query="", text="")

    ref_today = today or today_kolkata()
    working = raw
    date_from: date | None = None
    date_to: date | None = None
    amount_min_paise: int | None = None
    amount_max_paise: int | None = None
    direction: str | None = None
    category: str | None = None
    recurring: bool | None = None

    # 1. Explicit ISO date range: "from YYYY-MM-DD to YYYY-MM-DD"
    m = re.search(
        r"\bfrom\s+(\d{4}-\d{2}-\d{2})\s+to\s+(\d{4}-\d{2}-\d{2})\b",
        working,
        flags=re.IGNORECASE,
    )
    if m:
        try:
            date_from = date.fromisoformat(m.group(1))
            date_to = date.fromisoformat(m.group(2))
            if date_from > date_to:
                date_from, date_to = date_to, date_from
            working = _consume_span(working, m.start(), m.end())
        except ValueError:
            pass

    # 2. Relative date phrases
    if date_from is None and date_to is None:
        m = re.search(r"\blast\s+(\d{1,3})\s+days?\b", working, flags=re.IGNORECASE)
        if m:
            days = max(1, int(m.group(1)))
            date_from = ref_today - timedelta(days=days - 1)
            date_to = ref_today
            working = _consume_span(working, m.start(), m.end())

    if date_from is None and date_to is None:
        relative_patterns: list[tuple[str, tuple[date, date]]] = [
            (r"\btoday\b", (ref_today, ref_today)),
            (r"\byesterday\b", (ref_today - timedelta(days=1), ref_today - timedelta(days=1))),
            (
                r"\bthis\s+week\b",
                (
                    ref_today - timedelta(days=ref_today.weekday()),
                    ref_today,
                ),
            ),
            (
                r"\blast\s+week\b",
                (
                    ref_today - timedelta(days=ref_today.weekday() + 7),
                    ref_today - timedelta(days=ref_today.weekday() + 1),
                ),
            ),
            (
                r"\bthis\s+month\b",
                (date(ref_today.year, ref_today.month, 1), ref_today),
            ),
            (
                r"\blast\s+month\b",
                _month_bounds(
                    ref_today.year - 1 if ref_today.month == 1 else ref_today.year,
                    12 if ref_today.month == 1 else ref_today.month - 1,
                ),
            ),
            (
                r"\bthis\s+year\b",
                (date(ref_today.year, 1, 1), ref_today),
            ),
            (
                r"\blast\s+year\b",
                (date(ref_today.year - 1, 1, 1), date(ref_today.year - 1, 12, 31)),
            ),
        ]
        for pattern, bounds in relative_patterns:
            m = re.search(pattern, working, flags=re.IGNORECASE)
            if m:
                date_from, date_to = bounds
                working = _consume_span(working, m.start(), m.end())
                break

    # 3. Month names (e.g. "in November", "Nov 2025", "march")
    if date_from is None and date_to is None:
        month_alt = "|".join(sorted(MONTH_NAMES.keys(), key=len, reverse=True))
        m = re.search(
            rf"(?:\bin\s+)?\b({month_alt})\b(?:\s+(\d{{4}}))?",
            working,
            flags=re.IGNORECASE,
        )
        if m:
            month_num = MONTH_NAMES[m.group(1).lower()]
            if m.group(2):
                year = int(m.group(2))
            else:
                # Choose most recent occurrence not in the future.
                year = ref_today.year if month_num <= ref_today.month else ref_today.year - 1
            date_from, date_to = _month_bounds(year, month_num)
            working = _consume_span(working, m.start(), m.end())

    # 4. Single ISO date
    if date_from is None and date_to is None:
        m = re.search(r"\b(\d{4}-\d{2}-\d{2})\b", working)
        if m:
            try:
                single = date.fromisoformat(m.group(1))
                date_from = single
                date_to = single
                working = _consume_span(working, m.start(), m.end())
            except ValueError:
                pass

    # 5. Amount ranges
    # 5a. "between 500 and 2000" / "from 500 to 2000" / "500-2000"
    m = re.search(
        rf"\b(?:between\s+)?{_AMOUNT_NUM}\s*(?:and|to|-|–)\s*{_AMOUNT_NUM}\b",
        working,
        flags=re.IGNORECASE,
    )
    if m and (re.search(r"\bbetween\b", m.group(0), re.IGNORECASE) or "-" in m.group(0) or "–" in m.group(0) or re.search(r"\bto\b", m.group(0), re.IGNORECASE)):
        low = _rupees_to_paise(m.group(1))
        high = _rupees_to_paise(m.group(2))
        if low is not None and high is not None:
            amount_min_paise, amount_max_paise = (low, high) if low <= high else (high, low)
            working = _consume_span(working, m.start(), m.end())

    # 5b. "above 2000" / "over 2000" / "more than 2000" / "min 2000" / ">= 2000" / "> 2000"
    if amount_min_paise is None:
        m = re.search(
            rf"(?:\b(?:above|over|more\s+than|at\s+least|min(?:imum)?|greater\s+than)\b|>=?)\s*{_AMOUNT_NUM}",
            working,
            flags=re.IGNORECASE,
        )
        if m:
            val = _rupees_to_paise(m.group(1))
            if val is not None:
                amount_min_paise = val
                working = _consume_span(working, m.start(), m.end())

    # 5c. "below 500" / "under 500" / "less than 500" / "max 500" / "<= 500" / "< 500"
    if amount_max_paise is None:
        m = re.search(
            rf"(?:\b(?:below|under|less\s+than|at\s+most|max(?:imum)?|upto|up\s+to)\b|<=?)\s*{_AMOUNT_NUM}",
            working,
            flags=re.IGNORECASE,
        )
        if m:
            val = _rupees_to_paise(m.group(1))
            if val is not None:
                amount_max_paise = val
                working = _consume_span(working, m.start(), m.end())

    # 6. Direction keywords
    m = re.search(r"\b(debits?|spent|paid|expenses?)\b", working, flags=re.IGNORECASE)
    if m:
        direction = "debit"
        working = _consume_span(working, m.start(), m.end())
    else:
        m = re.search(r"\b(credits?|received|income)\b", working, flags=re.IGNORECASE)
        if m:
            direction = "credit"
            working = _consume_span(working, m.start(), m.end())

    # 7. Recurring keywords
    m = re.search(r"\b(recurring|mandates?|autopay|subscriptions?)\b", working, flags=re.IGNORECASE)
    if m:
        recurring = True
        working = _consume_span(working, m.start(), m.end())

    # 8. Category detection (custom user categories first, then built-in aliases)
    cat_lookup: dict[str, str] = {}
    if available_categories:
        for name in available_categories:
            cat_lookup[name.strip().lower()] = name.strip()
    for alias, target in CATEGORY_ALIASES.items():
        if available_categories is None or target.lower() in cat_lookup:
            cat_lookup.setdefault(alias, cat_lookup.get(target.lower(), target))

    # Prefer longer keys first so multi-word category names match cleanly
    for key in sorted(cat_lookup.keys(), key=len, reverse=True):
        m = re.search(rf"\b{re.escape(key)}\b", working, flags=re.IGNORECASE)
        if m:
            category = cat_lookup[key]
            working = _consume_span(working, m.start(), m.end())
            break

    # Clean leftover connector prepositions if they are the only residue around removed clauses
    remaining = re.sub(r"\s+", " ", working).strip(" ,;-")
    if remaining.lower() in {"in", "on", "for", "from", "to", "of", "at"}:
        remaining = ""

    chips: list[FilterChip] = []
    if date_from or date_to:
        chips.append(FilterChip(key="date", label="Date", value=_format_date_label(date_from, date_to)))
    if amount_min_paise is not None and amount_max_paise is not None:
        chips.append(
            FilterChip(
                key="amount",
                label="Amount",
                value=f"{_format_paise_short(amount_min_paise)} – {_format_paise_short(amount_max_paise)}",
            )
        )
    elif amount_min_paise is not None:
        chips.append(FilterChip(key="amount_min", label="Amount", value=f"≥ {_format_paise_short(amount_min_paise)}"))
    elif amount_max_paise is not None:
        chips.append(FilterChip(key="amount_max", label="Amount", value=f"≤ {_format_paise_short(amount_max_paise)}"))
    if direction:
        chips.append(FilterChip(key="direction", label="Type", value="Debit" if direction == "debit" else "Credit"))
    if category:
        chips.append(FilterChip(key="category", label="Category", value=category))
    if recurring:
        chips.append(FilterChip(key="recurring", label="Recurring", value="Yes"))

    return ParsedSearchQuery(
        raw_query=raw,
        text=remaining,
        date_from=date_from,
        date_to=date_to,
        amount_min_paise=amount_min_paise,
        amount_max_paise=amount_max_paise,
        direction=direction,
        category=category,
        recurring=recurring,
        chips=chips,
    )
