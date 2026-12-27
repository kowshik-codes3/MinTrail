import re
from collections import defaultdict
from datetime import date
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload
from app.core.auth import get_current_user
from app.core.database import get_db
from app.models.budget import Budget
from app.models.transaction import Transaction
from app.models.user import User
from app.routers.commitments import build_commitments_summary
from app.routers.transactions import to_out
from app.schemas.dashboard import (
    BudgetProgressOut,
    CategorySpendOut,
    DashboardOut,
    TopPayeeOut,
    TrendPointOut,
)

router = APIRouter(prefix="/dashboard", tags=["dashboard"])

MONTH_NAMES = ("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")
EXCLUDED_INCOME_CATEGORIES = {"Person", "Transfer", "Investment"}
REFUND_RE = re.compile(r"\b(refund|reversal|cashback reversal)\b", re.IGNORECASE)


def _month_key(d: date) -> str:
    return f"{d.year:04d}-{d.month:02d}"


def _parse_month(value: str) -> tuple[int, int]:
    match = re.fullmatch(r"(\d{4})-(0[1-9]|1[0-2])", value)
    if not match:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Month must be YYYY-MM.")
    return int(match.group(1)), int(match.group(2))


def _shift_month(year: int, month: int, delta: int) -> tuple[int, int]:
    total = year * 12 + (month - 1) + delta
    return total // 12, (total % 12) + 1


def _change_pct(curr: int, prev: int) -> int | None:
    if prev == 0:
        return None
    return round((curr - prev) * 100 / abs(prev))


def _is_spending_tx(tx: Transaction) -> bool:
    if tx.direction != "debit":
        return False
    if tx.category is None:
        return True
    return bool(tx.category.counts_as_spending)


def _is_income_tx(tx: Transaction) -> bool:
    if tx.direction != "credit":
        return False
    cat_name = tx.category.name if tx.category else "Uncategorised"
    if cat_name in EXCLUDED_INCOME_CATEGORIES:
        return False
    if tx.category is not None and not tx.category.counts_as_spending and cat_name not in ("Salary", "Interest"):
        return False
    if REFUND_RE.search(tx.description) or (tx.note_hint and REFUND_RE.search(tx.note_hint)):
        return False
    return True


@router.get("", response_model=DashboardOut)
def get_dashboard(
    month: str | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DashboardOut:
    txs = (
        db.execute(
            select(Transaction)
            .options(joinedload(Transaction.category))
            .where(Transaction.user_id == current_user.id)
            .order_by(Transaction.date.desc(), Transaction.id.desc())
        )
        .scalars()
        .all()
    )

    available_months = sorted({_month_key(tx.date) for tx in txs}, reverse=True)
    if month:
        year, mon = _parse_month(month)
        selected_month = f"{year:04d}-{mon:02d}"
    elif available_months:
        selected_month = available_months[0]
        year, mon = _parse_month(selected_month)
    else:
        today = date.today()
        year, mon = today.year, today.month
        selected_month = f"{year:04d}-{mon:02d}"

    prev_y, prev_m = _shift_month(year, mon, -1)
    prev_month = f"{prev_y:04d}-{prev_m:02d}"

    month_totals: dict[str, list[int]] = defaultdict(lambda: [0, 0])  # [income, spending]
    by_category_map: dict[str, int] = defaultdict(int)
    payee_map: dict[str, dict] = defaultdict(lambda: {"payee_name": "", "count": 0, "amount_paise": 0})
    selected_txs: list[Transaction] = []

    for tx in txs:
        mkey = _month_key(tx.date)
        if _is_income_tx(tx):
            month_totals[mkey][0] += tx.amount_paise
        elif _is_spending_tx(tx):
            month_totals[mkey][1] += tx.amount_paise

        if mkey == selected_month:
            selected_txs.append(tx)
            if _is_spending_tx(tx):
                cat_name = tx.category.name if tx.category else "Uncategorised"
                by_category_map[cat_name] += tx.amount_paise
                pkey = tx.payee_key or tx.description.strip().upper()
                pentry = payee_map[pkey]
                if not pentry["payee_name"]:
                    pentry["payee_name"] = tx.payee_name or tx.description
                pentry["count"] += 1
                pentry["amount_paise"] += tx.amount_paise

    income_paise, spending_paise = month_totals[selected_month]
    prev_income_paise, prev_spending_paise = month_totals[prev_month]
    net_saved_paise = income_paise - spending_paise
    prev_net_saved_paise = prev_income_paise - prev_spending_paise

    by_category = [
        CategorySpendOut(
            category=cat,
            amount_paise=amt,
            percent=round(amt * 100 / spending_paise) if spending_paise > 0 else 0,
        )
        for cat, amt in sorted(by_category_map.items(), key=lambda kv: (-kv[1], kv[0].lower()))
    ]

    trend: list[TrendPointOut] = []
    for offset in range(-5, 1):
        ty, tm = _shift_month(year, mon, offset)
        tkey = f"{ty:04d}-{tm:02d}"
        inc, spd = month_totals[tkey]
        trend.append(
            TrendPointOut(
                month=tkey,
                label=MONTH_NAMES[tm - 1],
                income_paise=inc,
                spending_paise=spd,
                net_saved_paise=inc - spd,
            )
        )

    top_payees = [
        TopPayeeOut(
            payee_key=pkey,
            payee_name=info["payee_name"],
            count=info["count"],
            amount_paise=info["amount_paise"],
        )
        for pkey, info in sorted(payee_map.items(), key=lambda kv: (-kv[1]["amount_paise"], kv[0]))[:5]
    ]

    budget_rows = (
        db.execute(
            select(Budget)
            .options(joinedload(Budget.category))
            .where(Budget.user_id == current_user.id)
            .order_by(Budget.id)
        )
        .scalars()
        .all()
    )
    budgets: list[BudgetProgressOut] = []
    for b in budget_rows:
        cat_name = b.category.name if b.category else "Other"
        spent = by_category_map.get(cat_name, 0)
        pct = round(spent * 100 / b.limit_paise) if b.limit_paise > 0 else 0
        status_label = "over" if pct > 100 else "near" if pct >= 80 else "normal"
        budgets.append(
            BudgetProgressOut(
                id=b.id,
                category=cat_name,
                limit_paise=b.limit_paise,
                spent_paise=spent,
                percent=pct,
                status=status_label,  # type: ignore[arg-type]
            )
        )

    return DashboardOut(
        selected_month=selected_month,
        available_months=available_months,
        income_paise=income_paise,
        spending_paise=spending_paise,
        net_saved_paise=net_saved_paise,
        prev_income_paise=prev_income_paise,
        prev_spending_paise=prev_spending_paise,
        prev_net_saved_paise=prev_net_saved_paise,
        income_change_pct=_change_pct(income_paise, prev_income_paise),
        spending_change_pct=_change_pct(spending_paise, prev_spending_paise),
        net_saved_change_pct=_change_pct(net_saved_paise, prev_net_saved_paise),
        by_category=by_category,
        trend=trend,
        top_payees=top_payees,
        budgets=budgets,
        recent_transactions=[to_out(tx) for tx in selected_txs[:5]],
        upcoming_commitments=[
            c for c in build_commitments_summary(db, current_user.id).items
            if c.status == "confirmed" and c.due_state in ("overdue", "due_7", "due_30", "no_recent_data")
        ][:5],
    )
