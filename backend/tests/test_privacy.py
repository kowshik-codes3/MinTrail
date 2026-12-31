from __future__ import annotations

from datetime import date
from unittest.mock import patch

from fastapi import FastAPI
from fastapi.routing import APIRoute
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.auth import get_current_user
from app.core.rate_limit import RateLimitMiddleware
from app.main import app, unhandled_exception_handler
from app.models.budget import Budget
from app.models.category import Category
from app.models.commitment import Commitment
from app.models.goal import Goal
from app.models.holding import Holding
from app.models.payee_label import PayeeLabel
from app.models.profile import Debt, UserProfile
from app.models.transaction import Transaction
from app.models.user import User


def _iter_api_routes(routes):
    for r in routes:
        if isinstance(r, APIRoute):
            yield r
        elif hasattr(r, "routes"):
            yield from _iter_api_routes(r.routes)
        elif hasattr(r, "original_router") and hasattr(r.original_router, "routes"):
            yield from _iter_api_routes(r.original_router.routes)


def _has_dep(dependant, target) -> bool:
    if dependant.call is target:
        return True
    return any(_has_dep(sub, target) for sub in dependant.dependencies)


def test_every_endpoint_except_health_requires_auth():
    checked = 0
    missing: list[tuple[list[str], str]] = []
    for route in _iter_api_routes(app.routes):
        if route.path == "/health":
            continue
        checked += 1
        if not _has_dep(route.dependant, get_current_user):
            missing.append((sorted(route.methods or []), route.path))
    assert checked > 0
    assert missing == [], f"Endpoints missing get_current_user: {missing}"


def test_delete_me_requires_auth(client: TestClient):
    resp = client.request("DELETE", "/me", json={"confirm": "DELETE"})
    assert resp.status_code == 401


def test_delete_me_requires_exact_confirmation(client: TestClient, db_session: Session):
    headers_a = {"Authorization": "Bearer token-user-a"}
    assert client.get("/me", headers=headers_a).status_code == 200

    resp = client.request("DELETE", "/me", headers=headers_a, json={"confirm": "delete"})
    assert resp.status_code == 400
    assert db_session.execute(select(User).where(User.firebase_uid == "uid-a")).scalar_one_or_none() is not None


def test_delete_me_removes_only_that_users_data_and_firebase_user(client: TestClient, db_session: Session):
    headers_a = {"Authorization": "Bearer token-user-a"}
    headers_b = {"Authorization": "Bearer token-user-b"}

    # Ensure both users exist
    user_a = User(firebase_uid="uid-a", email="alice@example.com", name="Alice A")
    user_b = User(firebase_uid="uid-b", email="bob@example.com", name="Bob B")
    db_session.add_all([user_a, user_b])
    db_session.flush()

    shared_cat = db_session.execute(select(Category).where(Category.name == "Dining")).scalar_one()

    for user, label in ((user_a, "A"), (user_b, "B")):
        custom_cat = Category(name=f"Custom-{label}", counts_as_spending=True, user_id=user.id)
        db_session.add(custom_cat)
        db_session.flush()

        db_session.add_all([
            Transaction(
                user_id=user.id,
                date=date(2026, 11, 10),
                amount_paise=50000,
                direction="debit",
                description=f"Test {label}",
                category_id=custom_cat.id,
                source="manual",
            ),
            PayeeLabel(user_id=user.id, pattern=f"PAYEE-{label}", direction="debit", category_id=shared_cat.id),
            Budget(user_id=user.id, category_id=shared_cat.id, limit_paise=100000),
            Commitment(
                user_id=user.id,
                payee_key=f"SUB-{label}",
                name=f"Sub {label}",
                type="Subscription",
                amount_paise=19900,
                frequency="monthly",
                next_due_date=date(2026, 12, 10),
                status="confirmed",
            ),
            UserProfile(user_id=user.id, dependents=0, current_savings_paise=100000, risk_level="medium", emergency_months=6),
            Debt(user_id=user.id, name=f"Loan {label}", balance_paise=500000, annual_rate_bps=1200, emi_paise=20000),
        ])
        goal = Goal(
            user_id=user.id,
            name=f"Goal {label}",
            target_paise=1000000,
            target_date=date(2030, 1, 1),
            priority=1,
            saved_paise=10000,
            inflation_bps=600,
        )
        db_session.add(goal)
        db_session.flush()
        db_session.add(
            Holding(
                user_id=user.id,
                goal_id=goal.id,
                name=f"FD {label}",
                holding_type="FD",
                value_paise=250000,
                source="manual",
                as_of_date=date(2026, 11, 10),
            )
        )
    db_session.commit()

    with patch("app.routers.me.delete_firebase_user") as mock_del_fb:
        resp = client.request("DELETE", "/me", headers=headers_a, json={"confirm": "DELETE"})
        assert resp.status_code == 200
        assert resp.json() == {"deleted": True}
        mock_del_fb.assert_called_once_with("uid-a")

    # User A completely gone across all tables
    assert db_session.execute(select(User).where(User.id == user_a.id)).scalar_one_or_none() is None
    for model in (Transaction, PayeeLabel, Budget, Commitment, UserProfile, Debt, Goal, Holding, Category):
        rows_a = db_session.execute(select(model).where(model.user_id == user_a.id)).scalars().all()
        assert rows_a == [], f"Leftover rows for User A in {model.__tablename__}"

    # User B completely untouched
    assert db_session.execute(select(User).where(User.id == user_b.id)).scalar_one_or_none() is not None
    for model in (Transaction, PayeeLabel, Budget, Commitment, UserProfile, Debt, Goal, Holding, Category):
        rows_b = db_session.execute(select(model).where(model.user_id == user_b.id)).scalars().all()
        assert len(rows_b) == 1, f"User B rows altered in {model.__tablename__}"

    # User B API still works
    assert client.get("/transactions", headers=headers_b).status_code == 200


def test_rate_limiter_returns_429_with_retry_after():
    test_app = FastAPI()
    test_app.add_middleware(RateLimitMiddleware, default_limit=2, upload_limit=1, window_seconds=60)

    @test_app.get("/ping")
    def ping():
        return {"ok": True}

    @test_app.post("/imports/preview")
    def upload():
        return {"ok": True}

    with TestClient(test_app) as c:
        assert c.get("/ping").status_code == 200
        assert c.get("/ping").status_code == 200
        blocked = c.get("/ping")
        assert blocked.status_code == 429
        assert "retry-after" in blocked.headers

        assert c.post("/imports/preview").status_code == 200
        assert c.post("/imports/preview").status_code == 429


def test_unhandled_exception_handler_hides_stack_trace():
    test_app = FastAPI()
    test_app.add_exception_handler(Exception, unhandled_exception_handler)

    @test_app.get("/boom")
    def boom():
        raise RuntimeError("SECRET_TOKEN_XYZ_12345")

    with TestClient(test_app, raise_server_exceptions=False) as c:
        resp = c.get("/boom")
        assert resp.status_code == 500
        assert resp.json() == {"detail": "Internal server error."}
        assert "SECRET_TOKEN_XYZ_12345" not in resp.text
        assert "Traceback" not in resp.text
