from collections.abc import Generator
import os
from typing import Any
from alembic import command
from alembic.config import Config
from fastapi import Header, HTTPException, status
from fastapi.testclient import TestClient
import pytest
from sqlalchemy import create_engine
from sqlalchemy.engine import Engine
from sqlalchemy.engine.url import make_url
from sqlalchemy.orm import Session, sessionmaker
from app.core.auth import verify_firebase_token
from app.core.config import normalize_database_url
from app.core.database import Base, get_db
from app.main import app, reset_rate_limits
from app.models.category import Category

ALLOWED_TEST_DB_HOSTS = frozenset({"localhost", "127.0.0.1"})


def validate_test_database_url(raw_url: str) -> str:
    """Allow tests to run ONLY against an explicit localhost/127.0.0.1 database URL."""
    cleaned = (raw_url or "").strip()
    if not cleaned:
        raise RuntimeError("TEST_DATABASE_URL is empty. Tests refuse to fall back to DATABASE_URL.")
    normalized = normalize_database_url(cleaned)
    try:
        parsed = make_url(normalized)
    except Exception as exc:
        raise RuntimeError(f"Invalid TEST_DATABASE_URL: {exc}") from exc

    host = (parsed.host or "").strip().lower()
    if host not in ALLOWED_TEST_DB_HOSTS:
        raise RuntimeError(
            f"Refusing to run tests against non-local database host {host!r}. "
            f"Allowed hosts: {sorted(ALLOWED_TEST_DB_HOSTS)}."
        )
    return normalized


@pytest.fixture()
def pg_test_url() -> str:
    """Read TEST_DATABASE_URL only (never DATABASE_URL or .env) and validate localhost allowlist."""
    raw = os.environ.get("TEST_DATABASE_URL", "").strip()
    if not raw:
        pytest.skip("Set TEST_DATABASE_URL to a localhost or 127.0.0.1 Postgres DB to run pg_trgm tests.")
    return validate_test_database_url(raw)


@pytest.fixture()
def pg_test_engine(pg_test_url: str) -> Generator[Engine, None, None]:
    """Create a validated local Postgres engine and run Alembic migrations on it ONLY."""
    safe_url = validate_test_database_url(pg_test_url)
    alembic_cfg = Config(os.path.join(os.path.dirname(__file__), "..", "alembic.ini"))
    alembic_cfg.set_main_option("script_location", os.path.join(os.path.dirname(__file__), "..", "alembic"))
    alembic_cfg.set_main_option("sqlalchemy.url", safe_url)
    # Re-verify the exact URL passed to Alembic before running any migration.
    validate_test_database_url(alembic_cfg.get_main_option("sqlalchemy.url") or "")
    command.upgrade(alembic_cfg, "head")

    engine = create_engine(safe_url, pool_pre_ping=True)
    try:
        yield engine
    finally:
        engine.dispose()

TEST_TOKENS: dict[str, dict[str, Any]] = {
    "token-user-a": {"uid": "uid-a", "email": "alice@example.com", "name": "Alice A"},
    "token-user-b": {"uid": "uid-b", "email": "bob@example.com", "name": "Bob B"},
}


@pytest.fixture()
def db_session(tmp_path) -> Generator[Session, None, None]:
    db_path = tmp_path / "test_mintrail.db"
    engine = create_engine(
        f"sqlite:///{db_path}",
        connect_args={"check_same_thread": False},
    )
    assert engine.url.drivername == "sqlite", "db_session fixture must only use isolated SQLite temp files."
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)

    session = TestingSessionLocal()
    try:
        session.add_all([
            Category(name="Salary"),
            Category(name="Housing"),
            Category(name="Groceries"),
            Category(name="Transport"),
            Category(name="Utilities"),
            Category(name="Dining"),
            Category(name="Shopping"),
            Category(name="Health"),
            Category(name="Other"),
            Category(name="Uncategorised"),
            Category(name="Interest", counts_as_spending=False),
            Category(name="Transfer", counts_as_spending=False),
            Category(name="Person", counts_as_spending=False),
            Category(name="Investment", counts_as_spending=False),
        ])
        session.commit()
        yield session
    finally:
        session.close()
        Base.metadata.drop_all(bind=engine)
        engine.dispose()


@pytest.fixture()
def client(db_session: Session) -> Generator[TestClient, None, None]:
    def override_get_db() -> Generator[Session, None, None]:
        yield db_session

    def override_verify_token(authorization: str | None = Header(default=None)) -> dict[str, Any]:
        if not authorization or not authorization.startswith("Bearer "):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Missing or invalid authorization header.",
            )
        token = authorization[len("Bearer "):].strip()
        claims = TEST_TOKENS.get(token)
        if claims is None:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid token.",
            )
        return claims

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[verify_firebase_token] = override_verify_token
    try:
        with TestClient(app) as test_client:
            reset_rate_limits()
            yield test_client
    finally:
        reset_rate_limits()
        app.dependency_overrides.clear()
