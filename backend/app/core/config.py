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


DATABASE_URL: str = normalize_database_url(os.getenv("DATABASE_URL", ""))
GOOGLE_APPLICATION_CREDENTIALS: str = os.getenv("GOOGLE_APPLICATION_CREDENTIALS", "")
ALLOWED_ORIGINS: list[str] = ["http://localhost:8443"]
