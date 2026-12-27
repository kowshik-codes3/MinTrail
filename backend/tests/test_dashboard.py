from fastapi.testclient import TestClient

AUTH_A = {"Authorization": "Bearer token-user-a"}
AUTH_B = {"Authorization": "Bearer token-user-b"}


def _add(client: TestClient, headers: dict, payload: dict) -> dict:
    r = client.post("/transactions", headers=headers, json=payload)
    assert r.status_code == 201
    return r.json()


def test_dashboard_empty_month(client: TestClient) -> None:
    r = client.get("/dashboard?month=2026-01", headers=AUTH_A)
    assert r.status_code == 200
    data = r.json()
    assert data["selected_month"] == "2026-01"
    assert data["income_paise"] == 0
    assert data["spending_paise"] == 0
    assert data["net_saved_paise"] == 0
    assert len(data["trend"]) == 6
    assert data["by_category"] == []
    assert data["top_payees"] == []


def test_dashboard_totals_exclusions_budgets_and_isolation(client: TestClient) -> None:
    # Previous month (Nov 2026)
    _add(client, AUTH_A, {"date": "2026-11-01", "amount_paise": 10000000, "direction": "credit", "description": "Nov Salary", "category": "Salary"})
    _add(client, AUTH_A, {"date": "2026-11-05", "amount_paise": 500000, "direction": "debit", "description": "Nov Groceries", "category": "Groceries"})

    # Current month (Dec 2026)
    _add(client, AUTH_A, {"date": "2026-12-01", "amount_paise": 12000000, "direction": "credit", "description": "Dec Salary", "category": "Salary"})
    # Credits that must NOT count as income
    _add(client, AUTH_A, {"date": "2026-12-02", "amount_paise": 200000, "direction": "credit", "description": "From Friend", "category": "Person"})
    _add(client, AUTH_A, {"date": "2026-12-03", "amount_paise": 50000, "direction": "credit", "description": "Order refund", "category": "Shopping"})

    # Spending debits
    _add(client, AUTH_A, {"date": "2026-12-05", "amount_paise": 800000, "direction": "debit", "description": "Fresh Mart", "category": "Groceries"})
    _add(client, AUTH_A, {"date": "2026-12-06", "amount_paise": 450000, "direction": "debit", "description": "Cafe Lunch", "category": "Dining"})
    _add(client, AUTH_A, {"date": "2026-12-07", "amount_paise": 100000, "direction": "debit", "description": "Metro Pass", "category": "Transport"})

    # Non-spending debits that must NOT count as spending
    _add(client, AUTH_A, {"date": "2026-12-08", "amount_paise": 1000000, "direction": "debit", "description": "Own Transfer", "category": "Transfer"})
    _add(client, AUTH_A, {"date": "2026-12-09", "amount_paise": 500000, "direction": "debit", "description": "SIP Mutual Fund", "category": "Investment"})
    _add(client, AUTH_A, {"date": "2026-12-10", "amount_paise": 300000, "direction": "debit", "description": "Sent to Friend", "category": "Person"})

    # User B noise
    _add(client, AUTH_B, {"date": "2026-12-05", "amount_paise": 9999900, "direction": "debit", "description": "Bob Spend", "category": "Shopping"})

    # Budgets: Groceries over (8000/6000=133%), Dining near (4500/5000=90%), Transport normal (1000/5000=20%)
    b1 = client.post("/budgets", headers=AUTH_A, json={"category": "Groceries", "limit_paise": 600000})
    assert b1.status_code == 201
    b2 = client.post("/budgets", headers=AUTH_A, json={"category": "Dining", "limit_paise": 500000})
    assert b2.status_code == 201
    b3 = client.post("/budgets", headers=AUTH_A, json={"category": "Transport", "limit_paise": 500000})
    assert b3.status_code == 201

    dash = client.get("/dashboard?month=2026-12", headers=AUTH_A).json()
    assert dash["selected_month"] == "2026-12"
    assert dash["income_paise"] == 12000000
    assert dash["spending_paise"] == 1350000
    assert dash["net_saved_paise"] == 10650000
    assert dash["prev_income_paise"] == 10000000
    assert dash["prev_spending_paise"] == 500000
    assert dash["income_change_pct"] == 20
    assert dash["spending_change_pct"] == 170

    assert [c["category"] for c in dash["by_category"]] == ["Groceries", "Dining", "Transport"]
    assert len(dash["top_payees"]) == 3
    assert dash["top_payees"][0]["payee_key"] == "FRESH MART"
    assert len(dash["recent_transactions"]) == 5

    bmap = {b["category"]: b for b in dash["budgets"]}
    assert bmap["Groceries"]["status"] == "over"
    assert bmap["Dining"]["status"] == "near"
    assert bmap["Transport"]["status"] == "normal"

    # Edit & delete budget (User B cannot delete User A's budget)
    bid = b3.json()["id"]
    assert client.delete(f"/budgets/{bid}", headers=AUTH_B).status_code == 404
    assert client.patch(f"/budgets/{bid}", headers=AUTH_A, json={"limit_paise": 200000}).status_code == 200
    assert client.delete(f"/budgets/{bid}", headers=AUTH_A).status_code == 204

    # User B dashboard is completely isolated
    dash_b = client.get("/dashboard?month=2026-12", headers=AUTH_B).json()
    assert dash_b["spending_paise"] == 9999900
    assert dash_b["budgets"] == []
