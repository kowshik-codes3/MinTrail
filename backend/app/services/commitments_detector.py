from __future__ import annotations

import calendar
import re
from collections import defaultdict
from dataclasses import dataclass
from datetime import date, timedelta
from statistics import median

FREQUENCIES = ("weekly", "monthly", "quarterly", "yearly")
COMMITMENT_TYPES = ("Subscription", "EMI", "Rent", "Insurance", "SIP", "Other")
EXCLUDED_CATEGORIES = {"Dining", "Groceries", "Shopping"}

# (min_days, max_days) tolerance windows
FREQUENCY_WINDOWS: dict[str, tuple[int, int]] = {
    "weekly": (6, 8),
    "monthly": (26, 35),
    "quarterly": (82, 100),
    "yearly": (350, 380),
}

AMOUNT_TOLERANCE_RATIO = 0.10  # ±10%
MIN_HISTORY_DAYS = 25


@dataclass(frozen=True)
class DebitEntry:
    date: date
    amount_paise: int
    payee_key: str
    payee_name: str
    description: str
    category: str
    is_mandate: bool


@dataclass(frozen=True)
class DetectedCommitment:
    payee_key: str
    name: str
    type: str
    amount_paise: int
    frequency: str
    next_due_date: date
    anchor_day: int
    last_paid_date: date
    confidence: str  # "likely" | "possible"
    occurrences: int


@dataclass(frozen=True)
class DetectionResult:
    commitments: list[DetectedCommitment]
    insufficient_history: bool
    history_days: int
    latest_tx_date: date | None


def advance_due_date(current: date, frequency: str, anchor_day: int | None = None) -> date:
    """
    Advance a due date by one frequency period, clamping month-ends cleanly
    (e.g., anchor_day=31: Jan 31 -> Feb 28/29 -> Mar 31).
    """
    if frequency == "weekly":
        return current + timedelta(days=7)

    target_day = anchor_day if anchor_day is not None else current.day
    if frequency == "monthly":
        months_to_add = 1
    elif frequency == "quarterly":
        months_to_add = 3
    elif frequency == "yearly":
        months_to_add = 12
    else:
        raise ValueError(f"Unsupported frequency: {frequency}")

    total_months = current.year * 12 + (current.month - 1) + months_to_add
    new_year = total_months // 12
    new_month = (total_months % 12) + 1
    last_day = calendar.monthrange(new_year, new_month)[1]
    return date(new_year, new_month, min(target_day, last_day))


def classify_commitment_type(name: str, description: str, category: str) -> str:
    text = f"{name} {description}".upper()
    if category == "Investment" or any(kw in text for kw in ("SIP", "MUTUAL FUND", "ZERODHA", "GROWW", "AURAGOLD", "KUVERA")):
        return "SIP"
    if category == "Housing" or re.search(r"\b(RENT|LANDLORD|SOCIETY|MAINTENANCE)\b", text):
        return "Rent"
    if re.search(r"\b(EMI|LOAN|BAJAJ|FINANCE|INSTALMENT|INSTALLMENT)\b", text):
        return "EMI"
    if re.search(r"\b(INSURANCE|LIC|POLICY|PREMIUM|STAR HEALTH|HDFC LIFE|ICICI PRU)\b", text):
        return "Insurance"
    if any(kw in text for kw in ("NETFLIX", "SPOTIFY", "HOTSTAR", "YOUTUBE", "GOOGLE PL", "OPENAI", "APPLE", "PRIME", "BROADBAND", "AIRTEL", "JIO", "ACT FIBER", "MANDATE", "SUBSCRIPTION")):
        return "Subscription"
    return "Other"


def _match_frequency(gaps: list[int]) -> str | None:
    if not gaps:
        return None
    for freq, (low, high) in FREQUENCY_WINDOWS.items():
        if all(low <= g <= high for g in gaps):
            return freq
    return None


def _amounts_within_tolerance(amounts: list[int]) -> tuple[bool, int]:
    med = int(round(median(amounts)))
    if med <= 0:
        return False, 0
    max_diff = int(round(med * AMOUNT_TOLERANCE_RATIO))
    ok = all(abs(a - med) <= max_diff for a in amounts)
    return ok, med


def detect_commitments(entries: list[DebitEntry]) -> DetectionResult:
    if not entries:
        return DetectionResult(commitments=[], insufficient_history=True, history_days=0, latest_tx_date=None)

    all_dates = [e.date for e in entries]
    min_date = min(all_dates)
    max_date = max(all_dates)
    history_days = (max_date - min_date).days
    insufficient_history = history_days < MIN_HISTORY_DAYS

    grouped: dict[str, list[DebitEntry]] = defaultdict(list)
    for entry in entries:
        if entry.payee_key:
            grouped[entry.payee_key].append(entry)

    detected: list[DetectedCommitment] = []

    for payee_key, group in grouped.items():
        group.sort(key=lambda e: e.date)
        has_mandate = any(e.is_mandate for e in group)
        sample = group[-1]

        # Avoid treating frequent shopping / food / grocery orders as subscriptions
        if sample.category in EXCLUDED_CATEGORIES and not has_mandate:
            continue

        # Single occurrence with mandate => "possible" (never confirmed automatically)
        if len(group) == 1:
            if has_mandate:
                anchor_day = sample.date.day
                detected.append(
                    DetectedCommitment(
                        payee_key=payee_key,
                        name=sample.payee_name,
                        type=classify_commitment_type(sample.payee_name, sample.description, sample.category),
                        amount_paise=sample.amount_paise,
                        frequency="monthly",
                        next_due_date=advance_due_date(sample.date, "monthly", anchor_day),
                        anchor_day=anchor_day,
                        last_paid_date=sample.date,
                        confidence="possible",
                        occurrences=1,
                    )
                )
            continue

        # Skip non-mandate interval guessing when history is too short
        if insufficient_history and not has_mandate:
            continue

        # Collapse multiple payments on the same day before interval analysis
        dedup_by_date: dict[date, DebitEntry] = {}
        for item in group:
            dedup_by_date[item.date] = item
        unique_rows = sorted(dedup_by_date.values(), key=lambda e: e.date)

        if len(unique_rows) < 2:
            if has_mandate:
                anchor_day = sample.date.day
                detected.append(
                    DetectedCommitment(
                        payee_key=payee_key,
                        name=sample.payee_name,
                        type=classify_commitment_type(sample.payee_name, sample.description, sample.category),
                        amount_paise=sample.amount_paise,
                        frequency="monthly",
                        next_due_date=advance_due_date(sample.date, "monthly", anchor_day),
                        anchor_day=anchor_day,
                        last_paid_date=sample.date,
                        confidence="possible",
                        occurrences=len(group),
                    )
                )
            continue

        gaps = [(unique_rows[i].date - unique_rows[i - 1].date).days for i in range(1, len(unique_rows))]
        amounts = [r.amount_paise for r in unique_rows]
        freq = _match_frequency(gaps)
        amounts_ok, med_amount = _amounts_within_tolerance(amounts)

        if freq is not None and amounts_ok:
            last_row = unique_rows[-1]
            anchor_day = unique_rows[0].date.day
            detected.append(
                DetectedCommitment(
                    payee_key=payee_key,
                    name=last_row.payee_name,
                    type=classify_commitment_type(last_row.payee_name, last_row.description, last_row.category),
                    amount_paise=med_amount,
                    frequency=freq,
                    next_due_date=advance_due_date(last_row.date, freq, anchor_day),
                    anchor_day=anchor_day,
                    last_paid_date=last_row.date,
                    confidence="likely",
                    occurrences=len(unique_rows),
                )
            )
        elif has_mandate:
            last_row = unique_rows[-1]
            anchor_day = last_row.date.day
            detected.append(
                DetectedCommitment(
                    payee_key=payee_key,
                    name=last_row.payee_name,
                    type=classify_commitment_type(last_row.payee_name, last_row.description, last_row.category),
                    amount_paise=med_amount if med_amount > 0 else last_row.amount_paise,
                    frequency=freq or "monthly",
                    next_due_date=advance_due_date(last_row.date, freq or "monthly", anchor_day),
                    anchor_day=anchor_day,
                    last_paid_date=last_row.date,
                    confidence="possible",
                    occurrences=len(unique_rows),
                )
            )

    detected.sort(key=lambda c: (c.confidence != "likely", c.next_due_date, c.name.lower()))
    return DetectionResult(
        commitments=detected,
        insufficient_history=insufficient_history,
        history_days=history_days,
        latest_tx_date=max_date,
    )


def compute_due_state(
    next_due_date: date,
    amount_paise: int,
    today: date,
    latest_tx_date: date | None,
    matching_paid_dates: list[date],
) -> str:
    """
    Returns one of: "paid" | "due_7" | "due_30" | "overdue" | "no_recent_data" | "upcoming"
    """
    window_start = next_due_date - timedelta(days=5)
    window_end = next_due_date + timedelta(days=5)
    if any(window_start <= d <= window_end for d in matching_paid_dates):
        return "paid"

    days_until = (next_due_date - today).days
    if days_until < 0:
        # Only mark overdue when statement history actually covers the due date
        if latest_tx_date is None or latest_tx_date < next_due_date:
            return "no_recent_data"
        return "overdue"
    if days_until <= 7:
        return "due_7"
    if days_until <= 30:
        return "due_30"
    return "upcoming"


def monthly_equivalent_paise(amount_paise: int, frequency: str) -> int:
    if frequency == "weekly":
        return int(round(amount_paise * 52 / 12))
    if frequency == "monthly":
        return amount_paise
    if frequency == "quarterly":
        return int(round(amount_paise / 3))
    if frequency == "yearly":
        return int(round(amount_paise / 12))
    return amount_paise


def yearly_equivalent_paise(amount_paise: int, frequency: str) -> int:
    if frequency == "weekly":
        return amount_paise * 52
    if frequency == "monthly":
        return amount_paise * 12
    if frequency == "quarterly":
        return amount_paise * 4
    if frequency == "yearly":
        return amount_paise
    return amount_paise * 12
