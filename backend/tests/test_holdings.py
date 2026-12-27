from fastapi.testclient import TestClient
from app.routers.holdings import _extract_cas_holdings

AUTH_A = {"Authorization": "Bearer token-user-a"}
AUTH_B = {"Authorization": "Bearer token-user-b"}


def test_extract_cas_holdings_strips_pii() -> None:
    fake_cas = {
        "investor_info": {"name": "Secret", "email": "x@y.com", "mobile": "9999999999", "address": "Hidden"},
        "pan": "ABCDE1234F",
        "folios": [
            {
                "folio": "12345",
                "PAN": "ABCDE1234F",
                "schemes": [
                    {"scheme": "Demo Index Fund Direct Growth", "valuation": {"value": "12345.67"}},
                ],
            }
        ],
    }
    extracted = _extract_cas_holdings(fake_cas)
    assert extracted == [("Demo Index Fund Direct Growth", "MF", 1234567)]


def test_manual_holding_link_to_goal_and_user_isolation(client: TestClient) -> None:
    goal = client.post(
        "/goals",
        headers=AUTH_A,
        json={"name": "Emergency Buffer", "target_paise": 5000000, "target_date": "2028-12-31", "priority": 1, "saved_paise": 1000000},
    ).json()

    h = client.post(
        "/holdings",
        headers=AUTH_A,
        json={"name": "Bank FD", "holding_type": "FD", "value_paise": 1500000, "goal_id": goal["id"]},
    )
    assert h.status_code == 201
    hid = h.json()["id"]

    # Goal total saved includes linked holding
    goals_a = client.get("/goals", headers=AUTH_A).json()
    assert goals_a[0]["linked_holdings_paise"] == 1500000
    assert goals_a[0]["total_saved_paise"] == 2500000

    # User B cannot see or link to User A's holding or goal
    assert client.get("/holdings", headers=AUTH_B).json() == []
    assert client.patch(f"/holdings/{hid}", headers=AUTH_B, json={"name": "Hack"}).status_code == 404
    assert client.delete(f"/holdings/{hid}", headers=AUTH_B).status_code == 404

    # Unlink & delete
    assert client.patch(f"/holdings/{hid}", headers=AUTH_A, json={"unlink_goal": True}).json()["goal_id"] is None
    assert client.delete(f"/holdings/{hid}", headers=AUTH_A).status_code == 204
