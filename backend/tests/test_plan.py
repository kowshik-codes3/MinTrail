from fastapi.testclient import TestClient

AUTH_A = {"Authorization": "Bearer token-user-a"}
AUTH_B = {"Authorization": "Bearer token-user-b"}


def test_plan_shortfall_suggests_no_investments(client: TestClient) -> None:
    client.put(
        "/profile",
        headers=AUTH_A,
        json={
            "monthly_salary_paise": 3000000,
            "dependents": 1,
            "has_health_insurance": False,
            "has_term_insurance": False,
            "current_savings_paise": 1000000,
            "risk_level": "medium",
            "emergency_months": 6,
        },
    )
    client.post(
        "/debts",
        headers=AUTH_A,
        json={"name": "Bike Loan", "balance_paise": 5000000, "annual_rate_bps": 1400, "emi_paise": 3500000},
    )
    plan = client.get("/plan", headers=AUTH_A).json()
    assert plan["leftover_paise"] == -500000
    assert plan["shortfall_paise"] == 500000
    assert all(a["kind"] != "goals" for a in plan["allocations"])
    assert "not investment advice" in plan["disclaimer"].lower()


def test_plan_debt_priority_no_double_count_and_user_isolation(client: TestClient) -> None:
    client.put(
        "/profile",
        headers=AUTH_A,
        json={
            "monthly_salary_paise": 10000000,
            "dependents": 0,
            "has_health_insurance": True,
            "has_term_insurance": True,
            "current_savings_paise": 5000000,
            "risk_level": "high",
            "emergency_months": 6,
        },
    )
    client.post(
        "/debts",
        headers=AUTH_A,
        json={"name": "Personal Loan", "balance_paise": 4000000, "annual_rate_bps": 1600, "emi_paise": 1000000},
    )
    client.post(
        "/commitments",
        headers=AUTH_A,
        json={
            "name": "Personal Loan",
            "type": "EMI",
            "amount_paise": 1000000,
            "frequency": "monthly",
            "next_due_date": "2027-01-05",
        },
    )

    plan = client.get("/plan", headers=AUTH_A).json()
    assert plan["debt_emis_paise"] == 1000000
    assert plan["confirmed_commitments_paise"] == 0
    assert plan["leftover_paise"] == 9000000
    assert plan["allocations"][0]["kind"] == "debt"
    assert plan["allocations"][0]["suggested_paise"] == 4000000

    assert client.get("/debts", headers=AUTH_B).json() == []
    plan_b = client.get("/plan", headers=AUTH_B).json()
    assert plan_b["salary_paise"] == 0
