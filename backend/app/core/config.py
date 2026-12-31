import os
from dotenv import load_dotenv

load_dotenv()


def normalize_database_url(url: str) -> str:
    """Convert postgresql:// or postgres:// URLs to postgresql+psycopg:// for psycopg 3."""
    if url.startswith("postgresql+"):
        return url
    if url.startswith("postgresql://"):
        return "postgresql+psycopg://" + url[len("postgresql://"):]
    if url.startswith("postgres://"):
        return "postgresql+psycopg://" + url[len("postgres://"):]
    return url


def parse_allowed_origins(raw: str | None) -> list[str]:
    if not raw or not raw.strip():
        return ["http://localhost:8443"]
    origins = [item.strip().rstrip("/") for item in raw.split(",") if item.strip()]
    return origins or ["http://localhost:8443"]


ENV: str = os.getenv("ENV", "development").strip().lower()
IS_PRODUCTION: bool = ENV == "production"
DATABASE_URL: str = normalize_database_url(os.getenv("DATABASE_URL", ""))
GOOGLE_APPLICATION_CREDENTIALS: str = os.getenv("GOOGLE_APPLICATION_CREDENTIALS", "")
ALLOWED_ORIGINS: list[str] = parse_allowed_origins(os.getenv("ALLOWED_ORIGINS"))
RATE_LIMIT_DEFAULT_PER_MIN: int = max(1, int(os.getenv("RATE_LIMIT_DEFAULT_PER_MIN", "120")))
RATE_LIMIT_UPLOAD_PER_MIN: int = max(1, int(os.getenv("RATE_LIMIT_UPLOAD_PER_MIN", "10")))
