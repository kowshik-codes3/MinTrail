import io
from datetime import date

import openpyxl
import pytest

from app.services.statement_parser import (
    ColumnMapping,
    StatementParseError,
    parse_amount_to_paise,
    parse_indian_date,
    parse_statement_file,
)
from app.services.statement_pipeline import (
    ExistingTxKey,
    categorise_description,
    run_statement_pipeline,
)


def test_parse_indian_date_formats() -> None:
    assert parse_indian_date("25/12/2026") == date(2026, 12, 25)
    assert parse_indian_date("05-01-2026") == date(2026, 1, 5)
    assert parse_indian_date("25 Dec 2026") == date(2026, 12, 25)
    assert parse_indian_date("2026-12-25") == date(2026, 12, 25)
    assert parse_indian_date("not a date") is None


def test_parse_indian_amounts_decimal_precision() -> None:
    assert parse_amount_to_paise("1,25,000.00") == (12500000, None)
    assert parse_amount_to_paise("₹1,234.56") == (123456, None)
    assert parse_amount_to_paise("19.99") == (1999, None)
    assert parse_amount_to_paise("500.50 Dr") == (50050, "debit")
    assert parse_amount_to_paise("250 Cr") == (25000, "credit")
    assert parse_amount_to_paise("(300.25)") == (-30025, None)
    assert parse_amount_to_paise("") is None


def test_rejects_xls_and_pdf() -> None:
    with pytest.raises(StatementParseError, match="not supported yet"):
        parse_statement_file("statement.xls", b"dummy")
    with pytest.raises(StatementParseError, match="not supported yet"):
        parse_statement_file("statement.pdf", b"dummy")


def test_skips_bank_header_footer_and_guesses_columns() -> None:
    csv_bytes = (
        "Sample Bank Ltd\n"
        "Account Statement\n"
        "Account No: XXXX1234\n"
        "\n"
        "Txn Date,Narration,Chq./Ref.No.,Withdrawal,Deposit,Closing Balance\n"
        "01/12/2026,MONTHLY SALARY,SAL-12,,\"1,25,000.00\",\"1,25,000.00\"\n"
        "02/12/2026,SWIGGY ORDER,UPI-01,450.50,,\"1,24,549.50\"\n"
        "\n"
        "Generated on 26/12/2026\n"
        "End of statement\n"
    ).encode("utf-8")

    result = run_statement_pipeline("december.csv", csv_bytes, existing=[], user_labels={})
    assert result.guessed_mapping.date == "Txn Date"
    assert result.guessed_mapping.description == "Narration"
    assert result.guessed_mapping.debit == "Withdrawal"
    assert result.guessed_mapping.credit == "Deposit"
    assert result.guessed_mapping.balance == "Closing Balance"
    assert result.guessed_mapping.reference == "Chq./Ref.No."
    assert len(result.rows) == 2
    assert result.flagged_count == 0
    assert result.rows[0].amount_paise == 12500000
    assert result.rows[0].direction == "credit"
    assert result.rows[1].category == "Dining"


def test_balance_check_newest_first_and_mismatch_flag() -> None:
    csv_bytes = (
        "Date,Description,Debit,Credit,Balance,Ref\n"
        "03/12/2026,ZOMATO,500.00,,1000.00,R3\n"
        "02/12/2026,UBER,200.00,,1600.00,R2\n"  # Mismatch vs 1000+500=1500
        "01/12/2026,SALARY,,1800.00,1800.00,R1\n"
    ).encode("utf-8")

    result = run_statement_pipeline("newest.csv", csv_bytes, existing=[], user_labels={})
    assert result.flagged_count == 1
    assert result.rows[0].reference_no == "R3"
    assert result.rows[0].balance_mismatch is True


def test_identical_payments_in_one_file_and_reupload() -> None:
    csv_bytes = (
        "Date,Description,Debit,Credit,Balance,Ref\n"
        "05/12/2026,IRCTC TICKET,500.00,,9500.00,UPI-SAME\n"
        "05/12/2026,IRCTC TICKET,500.00,,9000.00,UPI-SAME\n"
    ).encode("utf-8")

    # First upload: both identical rows kept as NEW
    first = run_statement_pipeline("tickets.csv", csv_bytes, existing=[], user_labels={})
    assert first.new_count == 2
    assert first.duplicate_count == 0

    # Re-upload after saving both: both marked DUPLICATE
    saved = [
        ExistingTxKey(r.date, r.amount_paise, r.direction, r.reference_no, r.balance_paise)
        for r in first.rows
    ]
    second = run_statement_pipeline("tickets.csv", csv_bytes, existing=saved, user_labels={})
    assert second.new_count == 0
    assert second.duplicate_count == 2


def test_xlsx_parsing_and_custom_mapping() -> None:
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.append(["Example Bank Export"])
    ws.append(["Dt", "Memo", "Amt", "Bal"])
    ws.append(["10/12/2026", "Custom Payee Coffee", "-250.00", "9750.00"])
    buf = io.BytesIO()
    wb.save(buf)

    override = ColumnMapping(date="Dt", description="Memo", amount="Amt", balance="Bal")
    result = run_statement_pipeline(
        "dec.xlsx",
        buf.getvalue(),
        existing=[],
        user_labels={"custom payee": "Dining"},
        override_mapping=override,
    )
    assert len(result.rows) == 1
    assert result.rows[0].amount_paise == 25000
    assert result.rows[0].direction == "debit"
    assert result.rows[0].category == "Dining"


def test_categorise_precedence() -> None:
    assert categorise_description("Swiggy Lunch", {"swiggy lunch": "Other"}) == "Other"
    assert categorise_description("Zomato order", {}) == "Dining"
    assert categorise_description("Random Local Shop", {}) == "Uncategorised"


def test_upi_payee_label_matches_across_different_utrs() -> None:
    from app.services.statement_pipeline import normalize_payee_pattern

    pat = normalize_payee_pattern("UPI/P2M/111111111111/Local Tea Shop/UPI/YES BANK")
    assert pat == "LOCAL TEA SHOP"
    # Different UTR, same merchant -> matches the saved label
    assert categorise_description(
        "UPI/P2M/999999999999/LOCAL TEA SHOP/UPI/HDFC BANK",
        {pat: "Dining"},
    ) == "Dining"


def test_axis_style_dr_cr_bal_and_unquoted_comma_in_particulars() -> None:
    csv_bytes = (
        "Tran Date,CHQNO,PARTICULARS,DR,CR,BAL,SOL\n"
        "01-12-2026,,UPI/P2M/SHOP,290.00,,1000.00,123\n"
        "02-12-2026,,UPI/P2M/CAFE, NO 2,330.00,,670.00,123\n"
    ).encode("utf-8")

    result = run_statement_pipeline("axis.csv", csv_bytes, existing=[], user_labels={})
    assert result.guessed_mapping.date == "Tran Date"
    assert result.guessed_mapping.debit == "DR"
    assert result.guessed_mapping.credit == "CR"
    assert result.guessed_mapping.balance == "BAL"
    assert len(result.rows) == 2
    assert result.rows[0].direction == "debit"
    assert result.rows[0].amount_paise == 29000
    # Unquoted comma in PARTICULARS must NOT shift 330.00 from DR into CR
    assert result.rows[1].direction == "debit"
    assert result.rows[1].amount_paise == 33000
    assert result.flagged_count == 0


def test_auto_detects_inverted_dr_cr_headers_using_balance_check() -> None:
    # Synthetic statement where DR holds incoming credits and CR holds outgoing debits
    csv_bytes = (
        "Tran Date,CHQNO,PARTICULARS,DR,CR,BAL,SOL\n"
        "01-10-2026,-,INTEREST CREDIT,25.00, ,1025.00,1000\n"
        "02-10-2026,-,CAFE PAYMENT, ,200.00,825.00,1000\n"
        "03-10-2026,-,GROCERY STORE, ,125.00,700.00,1000\n"
    ).encode("utf-8")

    result = run_statement_pipeline("inverted.csv", csv_bytes, existing=[], user_labels={})
    assert result.flagged_count == 0
    assert result.active_mapping.debit == "CR"
    assert result.active_mapping.credit == "DR"
    assert result.rows[0].direction == "credit"
    assert result.rows[0].amount_paise == 2500
    assert result.rows[1].direction == "debit"
    assert result.rows[1].amount_paise == 20000
    assert result.rows[2].direction == "debit"
    assert result.rows[2].amount_paise == 12500
