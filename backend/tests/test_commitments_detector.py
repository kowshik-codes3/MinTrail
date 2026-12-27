from datetime import date

from app.services.commitments_detector import (
    DebitEntry,
    advance_due_date,
    compute_due_state,
    detect_commitments,
    monthly_equivalent_paise,
    yearly_equivalent_paise,
)


def test_month_end_clamping_jan_31_to_feb_to_mar() -> None:
    d1 = date(2026, 1, 31)
    d2 = advance_due_date(d1, "monthly", anchor_day=31)
    assert d2 == date(2026, 2, 28)  # non-leap year
    d3 = advance_due_date(d2, "monthly", anchor_day=31)
    assert d3 == date(2026, 3, 31)

    # Leap year check
    assert advance_due_date(date(2024, 1, 31), "monthly", anchor_day=31) == date(2024, 2, 29)


def test_detects_monthly_with_10pct_variation_and_classifies_sip() -> None:
    entries = [
        DebitEntry(date(2026, 9, 5), 500000, "ALPHA SIP", "Alpha SIP", "Alpha SIP Fund", "Investment", True),
        DebitEntry(date(2026, 10, 6), 520000, "ALPHA SIP", "Alpha SIP", "Alpha SIP Fund", "Investment", True),
        DebitEntry(date(2026, 11, 4), 490000, "ALPHA SIP", "Alpha SIP", "Alpha SIP Fund", "Investment", True),
    ]
    res = detect_commitments(entries)
    assert res.insufficient_history is False
    assert len(res.commitments) == 1
    c = res.commitments[0]
    assert c.frequency == "monthly"
    assert c.type == "SIP"
    assert c.confidence == "likely"
    assert c.next_due_date == date(2026, 12, 5)


def test_single_mandate_is_possible_not_confirmed() -> None:
    entries = [
        DebitEntry(date(2026, 12, 10), 19900, "STREAM BOX", "Stream Box", "Stream Box Mandate", "Other", True),
    ]
    res = detect_commitments(entries)
    assert len(res.commitments) == 1
    assert res.commitments[0].confidence == "possible"


def test_frequent_dining_and_shopping_excluded() -> None:
    entries = [
        DebitEntry(date(2026, 9, 1), 35000, "CAFE CORNER", "Cafe Corner", "Cafe", "Dining", False),
        DebitEntry(date(2026, 10, 1), 35000, "CAFE CORNER", "Cafe Corner", "Cafe", "Dining", False),
        DebitEntry(date(2026, 11, 1), 35000, "CAFE CORNER", "Cafe Corner", "Cafe", "Dining", False),
    ]
    res = detect_commitments(entries)
    assert res.commitments == []


def test_insufficient_history_does_not_guess_non_mandate() -> None:
    entries = [
        DebitEntry(date(2026, 12, 1), 10000, "CLUB FEE", "Club Fee", "Club Fee", "Other", False),
        DebitEntry(date(2026, 12, 8), 10000, "CLUB FEE", "Club Fee", "Club Fee", "Other", False),
    ]
    res = detect_commitments(entries)
    assert res.insufficient_history is True
    assert res.commitments == []


def test_due_state_overdue_vs_no_recent_data_vs_paid() -> None:
    today = date(2026, 12, 27)
    # Past due AND statement covers it => overdue
    assert compute_due_state(date(2026, 12, 20), 50000, today, latest_tx_date=date(2026, 12, 26), matching_paid_dates=[]) == "overdue"
    # Past due AND statement ends before due date => no_recent_data
    assert compute_due_state(date(2026, 12, 20), 50000, today, latest_tx_date=date(2026, 12, 15), matching_paid_dates=[]) == "no_recent_data"
    # Matching debit within ±5 days => paid
    assert compute_due_state(date(2026, 12, 20), 50000, today, latest_tx_date=date(2026, 12, 26), matching_paid_dates=[date(2026, 12, 21)]) == "paid"
    # Upcoming windows
    assert compute_due_state(date(2026, 12, 30), 50000, today, latest_tx_date=date(2026, 12, 26), matching_paid_dates=[]) == "due_7"
    assert compute_due_state(date(2027, 1, 15), 50000, today, latest_tx_date=date(2026, 12, 26), matching_paid_dates=[]) == "due_30"


def test_monthly_and_yearly_equivalents() -> None:
    assert yearly_equivalent_paise(10000, "weekly") == 520000
    assert monthly_equivalent_paise(10000, "weekly") == 43333
    assert monthly_equivalent_paise(120000, "yearly") == 10000
    assert yearly_equivalent_paise(30000, "quarterly") == 120000
