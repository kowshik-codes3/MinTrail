import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
import firebase_admin
from firebase_admin import credentials
from app.core.config import (
    ALLOWED_ORIGINS,
    GOOGLE_APPLICATION_CREDENTIALS,
    IS_PRODUCTION,
    RATE_LIMIT_DEFAULT_PER_MIN,
    RATE_LIMIT_UPLOAD_PER_MIN,
)
from app.core.rate_limit import RateLimitMiddleware
from app.routers import budgets, commitments, categories, dashboard, goals, health, holdings, imports, me, plan, review, transactions

logger = logging.getLogger(__name__)


def init_firebase() -> None:
    if firebase_admin._apps:
        return
    if GOOGLE_APPLICATION_CREDENTIALS:
        try:
            cred = credentials.Certificate(GOOGLE_APPLICATION_CREDENTIALS)
            firebase_admin.initialize_app(cred)
        except Exception as exc:
            # Never log secret file paths/contents.
            logger.error("Failed to initialize Firebase Admin (%s).", type(exc).__name__)
    else:
        logger.warning("GOOGLE_APPLICATION_CREDENTIALS is not set; Firebase Admin not initialized.")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_firebase()
    yield


app = FastAPI(
    title="Mintrail API",
    version="0.1.0",
    lifespan=lifespan,
    docs_url=None if IS_PRODUCTION else "/docs",
    redoc_url=None if IS_PRODUCTION else "/redoc",
    openapi_url=None if IS_PRODUCTION else "/openapi.json",
)


@app.exception_handler(Exception)
async def unhandled_exception_handler(_request: Request, exc: Exception) -> JSONResponse:
    # Log only the exception type — never request bodies, tokens, passwords, or transaction data.
    logger.error("Unhandled server error (%s).", type(exc).__name__)
    return JSONResponse(
        status_code=500,
        content={"detail": "Internal server error."},
    )


app.add_middleware(
    RateLimitMiddleware,
    default_limit=RATE_LIMIT_DEFAULT_PER_MIN,
    upload_limit=RATE_LIMIT_UPLOAD_PER_MIN,
    window_seconds=60,
)


def reset_rate_limits() -> None:
    """Reset in-memory rate-limit counters (used between tests)."""
    node = getattr(app, "middleware_stack", None)
    while node is not None:
        if isinstance(node, RateLimitMiddleware):
            node.reset()
            break
        node = getattr(node, "app", None)

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)

app.include_router(health.router)
app.include_router(me.router)
app.include_router(categories.router)
app.include_router(transactions.router)
app.include_router(imports.router)
app.include_router(review.router)
app.include_router(budgets.router)
app.include_router(dashboard.router)
app.include_router(commitments.router)
app.include_router(plan.router)
app.include_router(goals.router)
app.include_router(holdings.router)
