from typing import Literal
from pydantic import BaseModel
from app.schemas.commitment import CommitmentOut
from app.schemas.transaction import TransactionOut


class CategorySpendOut(BaseModel):
    category: str
    amount_paise: int
    percent: int


class TrendPointOut(BaseModel):
    month: str  # YYYY-MM
    label: str  # e.g. Dec
    income_paise: int
    spending_paise: int
    net_saved_paise: int


class TopPayeeOut(BaseModel):
    payee_name: str
    payee_key: str
    count: int
    amount_paise: int


class BudgetProgressOut(BaseModel):
    id: int
    category: str
    limit_paise: int
    spent_paise: int
    percent: int
    status: Literal["normal", "near", "over"]


class DashboardOut(BaseModel):
    selected_month: str
    available_months: list[str]
    income_paise: int
    spending_paise: int
    net_saved_paise: int
    prev_income_paise: int
    prev_spending_paise: int
    prev_net_saved_paise: int
    income_change_pct: int | None
    spending_change_pct: int | None
    net_saved_change_pct: int | None
    by_category: list[CategorySpendOut]
    trend: list[TrendPointOut]
    top_payees: list[TopPayeeOut]
    budgets: list[BudgetProgressOut]
    recent_transactions: list[TransactionOut]
    upcoming_commitments: list[CommitmentOut] = []
