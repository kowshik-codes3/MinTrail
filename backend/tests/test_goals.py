from datetime import date
from fastapi.testclient import TestClient
from app.services.projections import compute_goal_projection

AUTH_A = {"Authorization": "Bearer token-user-a"}
AUTH_B = {"Authorization": "Bearer token-user-b"}


def test_short_term_goal_has_zero_equity() -> None:
    proj = compute_goal_projection(
        target_paise=10000000,
        saved_paise=2000000,
        target_date=date(2028, 6, 1),
        inflation_bps=600,
        risk_level="high",
        today=date(2026, 12, 27),
    )
    assert proj.allocation["equity"] == 0
    assert proj.allocation["equity"] + proj.allocation["debt"] + proj.allocation["gold"] == 100


def test_zero_return_and_past_target_date() -> None:
    zero_ret = {
        "equity": {"low": 0.0, "expected": 0.0, "high": 0.0},
        "debt": {"low": 0.0, "expected": 0.0, "high": 0.0},
        "gold": {"low": 0.0, "expected": 0.0, "high": 0.0},
    }
    proj = compute_goal_projection(
        target_paise=1200000,
        saved_paise=0,
        target_date=date(2027, 12, 27),
        inflation_bps=0,
        risk_level="medium",
        today=date(2026, 12, 27),
        override_returns=zero_ret,
    )
    assert proj.monthly_needed_paise == 100000

    past = compute_goal_projection(
        target_paise=500000,
        saved_paise=100000,
        target_date=date(2025, 1, 1),
        inflation_bps=600,
        risk_level="low",
        today=date(2026, 12, 27),
    )
    assert past.is_past_target_date is True
    assert past.monthly_needed_paise == 400000


def test_goals_crud_and_user_isolation(client: TestClient) -> None:
    created = client.post(
        "/goals",
        headers=AUTH_A,
        json={
            "name": "Home down payment",
            "target_paise": 150000000,
            "target_date": "2033-12-31",
            "priority": 1,
            "saved_paise": 20000000,
            "inflation_bps": 600,
        },
    )
    assert created.status_code == 201
    gid = created.json()["id"]
    assert created.json()["allocation"]["equity"] > 0

    assert client.get("/goals", headers=AUTH_B).json() == []
    assert client.patch(f"/goals/{gid}", headers=AUTH_B, json={"name": "Hack"}).status_code == 404
    assert client.delete(f"/goals/{gid}", headers=AUTH_B).status_code == 404
    assert client.delete(f"/goals/{gid}", headers=AUTH_A).status_code == 204
