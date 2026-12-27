from fastapi.testclient import TestClient

AUTH_A = {"Authorization": "Bearer token-user-a"}
AUTH_B = {"Authorization": "Bearer token-user-b"}


def _add_tx(client: TestClient, headers: dict, payload: dict) -> None:
    r = client.post("/transactions", headers=headers, json=payload)
    assert r.status_code == 201


def test_detect_no_duplicates_and_dismissed_stays_dismissed(client: TestClient) -> None:
    # Add 3 monthly subscription debits + 3 SIP debits
    for d in ("2026-09-05", "2026-10-05", "2026-11-05"):
        _add_tx(client, AUTH_A, {"date": d, "amount_paise": 49900, "direction": "debit", "description": "Music Plus", "category": "Other"})
        _add_tx(client, AUTH_A, {"date": d, "amount_paise": 500000, "direction": "debit", "description": "Index SIP", "category": "Investment"})

    # First detect
    d1 = client.post("/commitments/detect", headers=AUTH_A)
    assert d1.status_code == 200
    assert d1.json()["added_count"] == 2

    # Second detect must NOT duplicate
    d2 = client.post("/commitments/detect", headers=AUTH_A)
    assert d2.status_code == 200
    assert d2.json()["added_count"] == 0

    items = client.get("/commitments", headers=AUTH_A).json()["items"]
    assert len(items) == 2

    # Dismiss Music Plus -> re-running detect must NOT bring it back
    music = next(i for i in items if i["payee_key"] == "MUSIC PLUS")
    assert client.patch(f"/commitments/{music['id']}", headers=AUTH_A, json={"status": "dismissed"}).status_code == 200
    d3 = client.post("/commitments/detect", headers=AUTH_A)
    assert d3.json()["added_count"] == 0
    assert all(i["payee_key"] != "MUSIC PLUS" for i in client.get("/commitments", headers=AUTH_A).json()["items"])

    # Confirm Index SIP -> counted in SIP totals, NOT spending totals
    sip = next(i for i in items if i["payee_key"] == "INDEX SIP")
    assert client.patch(f"/commitments/{sip['id']}", headers=AUTH_A, json={"status": "confirmed"}).status_code == 200
    summary = client.get("/commitments", headers=AUTH_A).json()
    assert summary["monthly_sip_paise"] == 500000
    assert summary["yearly_sip_paise"] == 6000000
    assert summary["monthly_spending_paise"] == 0

    # User B cannot see or edit User A's commitments
    assert client.get("/commitments", headers=AUTH_B).json()["items"] == []
    assert client.patch(f"/commitments/{sip['id']}", headers=AUTH_B, json={"status": "dismissed"}).status_code == 404
    assert client.delete(f"/commitments/{sip['id']}", headers=AUTH_B).status_code == 404
