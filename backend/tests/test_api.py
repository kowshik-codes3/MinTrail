from fastapi.testclient import TestClient

AUTH_A = {"Authorization": "Bearer token-user-a"}
AUTH_B = {"Authorization": "Bearer token-user-b"}


def test_health_no_token(client: TestClient) -> None:
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_protected_endpoints_require_token(client: TestClient) -> None:
    assert client.get("/me").status_code == 401
    assert client.get("/categories").status_code == 401
    assert client.get("/transactions").status_code == 401
    assert (
        client.post(
            "/transactions",
            json={
                "date": "2026-12-26",
                "amount_paise": 50000,
                "direction": "debit",
                "description": "Test",
            },
        ).status_code
        == 401
    )


def test_me_creates_user_on_first_signin(client: TestClient) -> None:
    first = client.get("/me", headers=AUTH_A)
    assert first.status_code == 200
    data = first.json()
    assert data["firebase_uid"] == "uid-a"
    assert data["email"] == "alice@example.com"
    assert data["name"] == "Alice A"

    second = client.get("/me", headers=AUTH_A)
    assert second.status_code == 200
    assert second.json()["id"] == data["id"]


def test_categories_require_auth_and_return_seeded(client: TestClient) -> None:
    response = client.get("/categories", headers=AUTH_A)
    assert response.status_code == 200
    names = [item["name"] for item in response.json()]
    assert "Groceries" in names
    assert "Salary" in names


def test_user_a_cannot_see_user_b_transactions(client: TestClient) -> None:
    create_a = client.post(
        "/transactions",
        headers=AUTH_A,
        json={
            "date": "2026-12-20",
            "amount_paise": 125000,
            "direction": "debit",
            "description": "Alice groceries",
            "category": "Groceries",
        },
    )
    assert create_a.status_code == 201
    assert create_a.json()["source"] == "manual"

    create_b = client.post(
        "/transactions",
        headers=AUTH_B,
        json={
            "date": "2026-12-21",
            "amount_paise": 5000000,
            "direction": "credit",
            "description": "Bob salary",
            "category": "Salary",
        },
    )
    assert create_b.status_code == 201

    list_a = client.get("/transactions", headers=AUTH_A)
    assert list_a.status_code == 200
    descs_a = [item["description"] for item in list_a.json()]
    assert descs_a == ["Alice groceries"]

    list_b = client.get("/transactions", headers=AUTH_B)
    assert list_b.status_code == 200
    descs_b = [item["description"] for item in list_b.json()]
    assert descs_b == ["Bob salary"]


def test_user_id_and_source_in_body_are_ignored(client: TestClient) -> None:
    user_b = client.get("/me", headers=AUTH_B).json()

    created = client.post(
        "/transactions",
        headers=AUTH_A,
        json={
            "user_id": user_b["id"],
            "source": "statement",
            "date": "2026-12-22",
            "amount_paise": 45000,
            "direction": "debit",
            "description": "Spoof attempt",
            "category": "Groceries",
        },
    )
    assert created.status_code == 201
    assert created.json()["source"] == "manual"

    assert [t["description"] for t in client.get("/transactions", headers=AUTH_A).json()] == ["Spoof attempt"]
    assert client.get("/transactions", headers=AUTH_B).json() == []


def test_zero_or_negative_amount_rejected(client: TestClient) -> None:
    for bad_amount in (0, -100):
        response = client.post(
            "/transactions",
            headers=AUTH_A,
            json={
                "date": "2026-12-23",
                "amount_paise": bad_amount,
                "direction": "debit",
                "description": "Invalid amount",
                "category": "Groceries",
            },
        )
        assert response.status_code == 422
