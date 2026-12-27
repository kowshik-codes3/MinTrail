from fastapi.testclient import TestClient

from app.services.narration_parser import make_payee_key, parse_narration
from app.services.statement_pipeline import categorise_narration

AUTH_A = {"Authorization": "Bearer token-user-a"}
AUTH_B = {"Authorization": "Bearer token-user-b"}


def test_parse_upi_double_and_trailing_slashes_and_mandate() -> None:
    p = parse_narration("UPI/P2M/123456789012/Demo Stream/NSDL PAYM/MandateE//P2V/")
    assert p.upi_type == "P2M"
    assert p.reference_no == "123456789012"
    assert p.payee_name == "Demo Stream"
    assert p.payee_key == "DEMO STREAM"
    assert p.is_mandate is True
    assert p.is_interest is False


def test_parse_upi_extracts_note_hint() -> None:
    p = parse_narration("UPI/P2A/998877665544/Rohan K/SBIN/Dinner split//")
    assert p.upi_type == "P2A"
    assert p.payee_name == "Rohan K"
    assert p.note_hint == "Dinner split"
    assert p.is_mandate is False


def test_parse_interest_line() -> None:
    p = parse_narration("SB:000011112222:Int.Pd:01-07-2026 to 30-09-2026")
    assert p.is_interest is True
    cat, src = categorise_narration(p, "credit", {})
    assert cat == "Interest"
    assert src == "interest_rule"


def test_p2a_is_never_auto_categorised_without_user_label() -> None:
    # Even with merchant-like or keyword words, P2A stays Uncategorised
    p = parse_narration("UPI/P2A/111122223333/Swiggy Hotel/HDFC/Rent//")
    cat, src = categorise_narration(p, "debit", {})
    assert cat == "Uncategorised"
    assert src == "default"

    # Once user explicitly labels (payee_key, direction), it applies
    cat2, src2 = categorise_narration(p, "debit", {(p.payee_key, "debit"): "Person"})
    assert cat2 == "Person"
    assert src2 == "user_label"


def test_mandate_alone_never_guesses_category() -> None:
    p = parse_narration("UPI/P2M/222233334444/Unknown Club/AXIS BANK/Mandate//P2V/")
    assert p.is_mandate is True
    cat, src = categorise_narration(p, "debit", {})
    assert cat == "Uncategorised"
    assert src == "default"


def test_prefix_match_for_truncated_payee_names() -> None:
    # "BUNDL " truncated vs "BUNDL TECHNOLOGIES" (>= 6 chars)
    p = parse_narration("UPI/P2M/333344445555/BUNDL TECH/UPI/YES BANK")
    cat, src = categorise_narration(p, "debit", {})
    assert cat == "Dining"
    assert src == "merchant_rule"

    # User label truncated prefix match (>= 6 chars)
    user_p = parse_narration("UPI/P2M/444455556666/Local Bakery/UPI/HDFC BANK")
    cat_u, src_u = categorise_narration(user_p, "debit", {(make_payee_key("Local Bakery Shop"), "debit"): "Dining"})
    assert cat_u == "Dining"
    assert src_u == "user_label"


def test_review_grouping_apply_undo_custom_category_and_manual_protection(client: TestClient) -> None:
    # Create custom non-spending category
    custom = client.post("/categories", headers=AUTH_A, json={"name": "Allowance", "counts_as_spending": False})
    assert custom.status_code == 201
    assert custom.json()["counts_as_spending"] is False

    # Seed two uncategorised P2A transactions for same payee, one P2M mandate, and one manual
    client.post(
        "/imports/confirm",
        headers=AUTH_A,
        files={
            "file": (
                "sample.csv",
                (
                    "Date,Description,Debit,Credit,Balance,Ref\n"
                    "01/12/2026,UPI/P2A/101/Rohan K/SBIN/Lunch/,200.00,,9800.00,R1\n"
                    "02/12/2026,UPI/P2A/102/Rohan K/SBIN/Tea/,100.00,,9700.00,R2\n"
                    "03/12/2026,UPI/P2M/103/Mystery Box/AXIS/Mandate//P2V/,500.00,,9200.00,R3\n"
                ).encode("utf-8"),
                "text/csv",
            )
        },
    )

    # User A review groups: Rohan K (2 txns, 300.00) first, Mystery Box (1 txn, is_mandate=True) second
    groups = client.get("/review/groups", headers=AUTH_A).json()
    assert len(groups) == 2
    assert groups[0]["payee_key"] == "ROHAN K"
    assert groups[0]["count"] == 2
    assert groups[0]["total_paise"] == 30000
    assert groups[0]["upi_type"] == "P2A"
    assert groups[1]["payee_key"] == "MYSTERY BOX"
    assert groups[1]["is_mandate"] is True

    # User B sees NO groups from User A
    assert client.get("/review/groups", headers=AUTH_B).json() == []

    # Apply Allowance to Rohan K group
    applied = client.post(
        "/review/apply",
        headers=AUTH_A,
        json={"groups": [{"payee_key": "ROHAN K", "direction": "debit"}], "category": "Allowance"},
    )
    assert applied.status_code == 200
    adata = applied.json()
    assert adata["updated_count"] == 2

    # Re-run categorisation must NEVER overwrite manual choices
    recat = client.post("/review/recategorise", headers=AUTH_A).json()
    assert recat["after_categorised"] == 2

    # Undo restores both transactions back to Uncategorised
    undone = client.post(
        "/review/undo",
        headers=AUTH_A,
        json={
            "tx_snapshots": adata["tx_snapshots"],
            "label_snapshots": adata["label_snapshots"],
        },
    )
    assert undone.status_code == 200
    assert undone.json()["restored_count"] == 2
    assert len(client.get("/review/groups", headers=AUTH_A).json()) == 2
