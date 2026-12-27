import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
import firebase_admin
from firebase_admin import credentials
from app.core.config import ALLOWED_ORIGINS, GOOGLE_APPLICATION_CREDENTIALS
from app.routers import budgets, commitments, categories, dashboard, goals, health, holdings, imports, me, plan, review, transactions

logger = logging.getLogger(__name__)


def init_firebase() -> None:
    if firebase_admin._apps:
        return
    if GOOGLE_APPLICATION_CREDENTIALS:
        cred = credentials.Certificate(GOOGLE_APPLICATION_CREDENTIALS)
        firebase_admin.initialize_app(cred)
    else:
        logger.warning("GOOGLE_APPLICATION_CREDENTIALS is not set; Firebase Admin not initialized.")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_firebase()
    yield


app = FastAPI(title="Mintrail API", version="0.1.0", lifespan=lifespan)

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
