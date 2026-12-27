from __future__ import annotations

from collections.abc import Generator
from datetime import date
from typing import Any

from fastapi import Header, HTTPException, status
from fastapi.testclient import TestClient
import pytest
from sqlalchemy import text
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, sessionmaker

from app.core.auth import verify_firebase_token
from app.core.database import get_db
from app.main import app
from app.models.category import Category
from app.models.transaction import Transaction
from app.models.user import User
from app.services.search_parser import KOLKATA_TZ, parse_search_query
from tests.conftest import validate_test_database_url

TEST_TOKENS: dict[str, dict[str, Any]] = {
    "token-user-a": {"uid": "search-uid-a", "email": "alice@example.com", "name": "Alice A"},
    "token-user-b": {"uid": "search-uid-b", "email": "bob@example.com", "name": "Bob B"},
}


# ---------------------------------------------------------------------------
# 1. Deterministic query parser tests (Asia/Kolkata)
# ---------------------------------------------------------------------------

def test_parser_uses_asia_kolkata_timezone():
    assert str(KOLKATA_TZ) == "Asia/Kolkata"


def test_parser_swiggy_last_month():
    # Today: 27 Dec 2026 (IST) -> last month is Nov 2026
    res = parse_search_query("swiggy last month", today=date(2026, 12, 27))
    assert res.text.lower() == "swiggy"
    assert res.date_from == date(2026, 11, 1)
    assert res.date_to == date(2026, 11, 30)
    assert any(c.key == "date" and "Nov 2026" in c.value for c in res.chips)


def test_parser_last_month_january_rolls_to_prev_year():
    res = parse_search_query("uber last month", today=date(2027, 1, 5))
    assert res.text.lower() == "uber"
    assert res.date_from == date(2026, 12, 1)
    assert res.date_to == date(2026, 12, 31)


def test_parser_above_2000_in_november():
    res = parse_search_query("above 2000 in November", today=date(2026, 12, 27))
    assert res.text == ""
    assert res.amount_min_paise == 200000
    assert res.amount_max_paise is None
    assert res.date_from == date(2026, 11, 1)
    assert res.date_to == date(2026, 11, 30)


def test_parser_food_this_week():
    # 27 Dec 2026 is a Sunday (weekday=6) -> week starts Mon 21 Dec 2026
    res = parse_search_query(
        "food this week",
        available_categories=["Dining", "Groceries", "Transport"],
        today=date(2026, 12, 27),
    )
    assert res.text == ""
    assert res.category == "Dining"
    assert res.date_from == date(2026, 12, 21)
    assert res.date_to == date(2026, 12, 27)


def test_parser_amount_between_and_under():
    r1 = parse_search_query("between ₹500 and 2,500", today=date(2026, 12, 27))
    assert r1.amount_min_paise == 50000
    assert r1.amount_max_paise == 250000

    r2 = parse_search_query("under 500 coffee", today=date(2026, 12, 27))
    assert r2.amount_max_paise == 50000
    assert r2.text.lower() == "coffee"


def test_parser_direction_and_recurring():
    r1 = parse_search_query("recurring debit above 100", today=date(2026, 12, 27))
    assert r1.recurring is True
    assert r1.direction == "debit"
    assert r1.amount_min_paise == 10000

    r2 = parse_search_query("received salary last 7 days", available_categories=["Salary"], today=date(2026, 12, 27))
    assert r2.direction == "credit"
    assert r2.category == "Salary"
    assert r2.date_from == date(2026, 12, 21)
    assert r2.date_to == date(2026, 12, 27)


# ---------------------------------------------------------------------------
# 2. Database safety guard tests (never connect to any DB)
# ---------------------------------------------------------------------------

@pytest.mark.parametrize(
    "remote_url",
    [
        "postgresql://user:pass@db.example-remote.invalid:5432/mintrail_test",
        "postgresql+psycopg://user:pass@10.0.0.5:5432/mintrail_test",
        "postgresql://user:pass@postgres.internal:5432/mintrail_test",
        "",
    ],
)
def test_validate_test_database_url_rejects_remote_or_empty(remote_url: str):
    with pytest.raises(RuntimeError):
        validate_test_database_url(remote_url)


@pytest.mark.parametrize(
    "local_url",
    [
        "postgresql://postgres:postgres@localhost:5439/mintrail_test",
        "postgresql+psycopg://postgres:postgres@127.0.0.1:5433/mintrail_test",
    ],
)
def test_validate_test_database_url_accepts_localhost(local_url: str):
    validated = validate_test_database_url(local_url)
    assert validated.startswith("postgresql+psycopg://")


# ---------------------------------------------------------------------------
# 3. Postgres pg_trgm integration tests (shared validated local fixture)
# ---------------------------------------------------------------------------

@pytest.fixture()
def pg_client(pg_test_engine: Engine) -> Generator[tuple[TestClient, Session], None, None]:
    # Re-verify validated local host before any TRUNCATE.
    validate_test_database_url(pg_test_engine.url.render_as_string(hide_password=False))

    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=pg_test_engine)
    session = TestingSessionLocal()
    try:
        # Reset data cleanly for each test
        session.execute(text("TRUNCATE TABLE transactions, payee_labels, categories, users RESTART IDENTITY CASCADE"))
        session.commit()

        cats = {
            name: Category(name=name, counts_as_spending=(name not in {"Transfer", "Investment", "Interest", "Person"}))
            for name in ["Salary", "Dining", "Groceries", "Transport", "Utilities", "Shopping", "Uncategorised"]
        }
        session.add_all(cats.values())
        alice = User(firebase_uid="search-uid-a", email="alice@example.com", name="Alice A")
        bob = User(firebase_uid="search-uid-b", email="bob@example.com", name="Bob B")
        session.add_all([alice, bob])
        session.flush()

        # Alice transactions
        session.add_all([
            Transaction(
                user_id=alice.id,
                date=date(2026, 11, 20),
                amount_paise=45000,
                direction="debit",
                description="UPI/P2M/1111/Swiggy/UPI/lunch order",
                category_id=cats["Dining"].id,
                reference_no="REF-SWG-001",
                payee_name="Swiggy",
                payee_key="SWIGGY",
                note_hint="lunch order",
                is_mandate=False,
                source="statement",
            ),
            Transaction(
                user_id=alice.id,
                date=date(2026, 11, 15),
                amount_paise=250000,
                direction="debit",
                description="UPI/P2M/2222/Swiggy Instamart/UPI/weekly",
                category_id=cats["Groceries"].id,
                reference_no="REF-SWG-002",
                payee_name="Swiggy Instamart",
                payee_key="SWIGGY INSTAMART",
                note_hint="weekly groceries",
                is_mandate=False,
                source="statement",
            ),
            Transaction(
                user_id=alice.id,
                date=date(2026, 10, 10),
                amount_paise=120000,
                direction="debit",
                description="UPI/P2M/3333/Zomato/UPI/dinner",
                category_id=cats["Dining"].id,
                reference_no="REF-ZOM-001",
                payee_name="Zomato",
                payee_key="ZOMATO",
                note_hint="birthday treat",
                is_mandate=False,
                source="statement",
            ),
            Transaction(
                user_id=alice.id,
                date=date(2026, 11, 25),
                amount_paise=19900,
                direction="debit",
                description="UPI/P2M/4444/Spotify/Mandate/music",
                category_id=cats["Utilities"].id,
                reference_no="REF-SPT-001",
                payee_name="Spotify",
                payee_key="SPOTIFY",
                note_hint="music",
                is_mandate=True,
                source="statement",
            ),
            Transaction(
                user_id=alice.id,
                date=date(2026, 11, 28),
                amount_paise=5000000,
                direction="credit",
                description="NEFT/ACME CORP/SALARY NOV",
                category_id=cats["Salary"].id,
                reference_no="REF-SAL-001",
                payee_name="ACME CORP",
                payee_key="ACME CORP",
                note_hint="nov salary",
                is_mandate=False,
                source="statement",
            ),
            Transaction(
                user_id=alice.id,
                date=date(2026, 11, 22),
                amount_paise=10000,
                direction="credit",
                description="UPI/P2M/5555/Swiggy/Refund",
                category_id=cats["Dining"].id,
                reference_no="REF-SWG-REF",
                payee_name="Swiggy",
                payee_key="SWIGGY",
                note_hint="refund",
                is_mandate=False,
                source="statement",
            ),
        ])

        # Bob transaction (must NEVER leak to Alice)
        session.add(
            Transaction(
                user_id=bob.id,
                date=date(2026, 11, 21),
                amount_paise=999900,
                direction="debit",
                description="UPI/P2M/9999/Swiggy/UPI/secret",
                category_id=cats["Dining"].id,
                reference_no="REF-BOB-999",
                payee_name="Swiggy",
                payee_key="SWIGGY",
                note_hint="bob private order",
                is_mandate=True,
                source="statement",
            )
        )
        session.commit()

        def override_get_db() -> Generator[Session, None, None]:
            yield session

        def override_verify_token(authorization: str | None = Header(default=None)) -> dict[str, Any]:
            if not authorization or not authorization.startswith("Bearer "):
                raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing token.")
            claims = TEST_TOKENS.get(authorization[len("Bearer "):].strip())
            if claims is None:
                raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token.")
            return claims

        app.dependency_overrides[get_db] = override_get_db
        app.dependency_overrides[verify_firebase_token] = override_verify_token
        try:
            with TestClient(app) as client:
                yield client, session
        finally:
            app.dependency_overrides.clear()
    finally:
        session.close()


def test_pg_trgm_extension_and_indexes_exist(pg_client):
    _, session = pg_client
    ext = session.execute(text("SELECT extname FROM pg_extension WHERE extname = 'pg_trgm'")).scalar_one_or_none()
    assert ext == "pg_trgm"
    idx_names = {
        row[0]
        for row in session.execute(text("SELECT indexname FROM pg_indexes WHERE tablename = 'transactions'")).all()
    }
    assert "ix_tx_payee_name_trgm" in idx_names
    assert "ix_tx_description_trgm" in idx_names
    assert "ix_tx_note_hint_trgm" in idx_names
    assert "ix_tx_reference_no_trgm" in idx_names


def test_pg_exact_vs_partial_ranking(pg_client):
    client, _ = pg_client
    resp = client.get("/transactions/search", params={"q": "swiggy"}, headers={"Authorization": "Bearer token-user-a"})
    assert resp.status_code == 200
    data = resp.json()
    assert data["total_count"] == 3
    # Exact payee "Swiggy" rows rank before partial "Swiggy Instamart"
    assert data["items"][0]["match_type"] == "exact"
    assert data["items"][1]["match_type"] == "exact"
    assert data["items"][2]["match_type"] == "partial"
    assert data["items"][2]["payee_name"] == "Swiggy Instamart"


def test_pg_fuzzy_typo_matching(pg_client):
    client, _ = pg_client
    resp = client.get("/transactions/search", params={"q": "swigy"}, headers={"Authorization": "Bearer token-user-a"})
    assert resp.status_code == 200
    data = resp.json()
    assert data["total_count"] >= 2
    assert all(item["match_type"] == "fuzzy" for item in data["items"])
    assert any(item["payee_name"] == "Swiggy" for item in data["items"])


def test_pg_search_note_reference_and_category(pg_client):
    client, _ = pg_client
    headers = {"Authorization": "Bearer token-user-a"}

    # By note_hint
    r_note = client.get("/transactions/search", params={"q": "birthday"}, headers=headers).json()
    assert r_note["total_count"] == 1
    assert r_note["items"][0]["payee_name"] == "Zomato"

    # By reference_no
    r_ref = client.get("/transactions/search", params={"q": "REF-SPT-001"}, headers=headers).json()
    assert r_ref["total_count"] == 1
    assert r_ref["items"][0]["payee_name"] == "Spotify"
    assert r_ref["items"][0]["match_type"] == "exact"


def test_pg_totals_over_all_results_and_pagination(pg_client):
    client, _ = pg_client
    headers = {"Authorization": "Bearer token-user-a"}

    # Page size 1: totals must still cover ALL 3 matching Swiggy rows for Alice
    resp = client.get(
        "/transactions/search",
        params={"q": "swiggy", "page": 1, "page_size": 1},
        headers=headers,
    )
    assert resp.status_code == 200
    data = resp.json()
    assert len(data["items"]) == 1
    assert data["total_count"] == 3
    assert data["total_pages"] == 3
    # Alice Swiggy debits: 45000 + 250000 = 295000; credits: 10000
    assert data["total_spent_paise"] == 295000
    assert data["total_received_paise"] == 10000


def test_pg_combined_filters_and_sorting(pg_client):
    client, _ = pg_client
    headers = {"Authorization": "Bearer token-user-a"}

    # Amount range + direction + date range
    resp = client.get(
        "/transactions/search",
        params={
            "date_from": "2026-11-01",
            "date_to": "2026-11-30",
            "direction": "debit",
            "amount_min_paise": 20000,
            "sort": "amount_desc",
        },
        headers=headers,
    )
    assert resp.status_code == 200
    data = resp.json()
    assert [i["payee_name"] for i in data["items"]] == ["Swiggy Instamart", "Swiggy"]

    # Recurring filter
    rec = client.get("/transactions/search", params={"recurring": "true"}, headers=headers).json()
    assert rec["total_count"] == 1
    assert rec["items"][0]["payee_name"] == "Spotify"


def test_pg_user_isolation_and_suggestions(pg_client):
    client, _ = pg_client
    headers_a = {"Authorization": "Bearer token-user-a"}
    headers_b = {"Authorization": "Bearer token-user-b"}

    res_a = client.get("/transactions/search", params={"q": "bob private"}, headers=headers_a).json()
    assert res_a["total_count"] == 0

    res_b = client.get("/transactions/search", params={"q": "swiggy"}, headers=headers_b).json()
    assert res_b["total_count"] == 1
    assert res_b["total_spent_paise"] == 999900

    sug_a = client.get("/transactions/suggestions", params={"q": "sp"}, headers=headers_a).json()
    assert "Spotify" in sug_a["payees"]

    sug_b = client.get("/transactions/suggestions", params={"q": "sp"}, headers=headers_b).json()
    assert "Spotify" not in sug_b["payees"]
