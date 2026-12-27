from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import or_, select
from sqlalchemy.orm import Session, joinedload
from app.core.auth import get_current_user
from app.core.database import get_db
from app.models.budget import Budget
from app.models.category import Category
from app.models.user import User
from app.schemas.budget import BudgetOut, BudgetUpdate, BudgetUpsert

router = APIRouter(prefix="/budgets", tags=["budgets"])


def _to_out(budget: Budget) -> BudgetOut:
    return BudgetOut(
        id=budget.id,
        category_id=budget.category_id,
        category=budget.category.name if budget.category else "Other",
        limit_paise=budget.limit_paise,
    )


@router.get("", response_model=list[BudgetOut])
def list_budgets(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[BudgetOut]:
    rows = (
        db.execute(
            select(Budget)
            .options(joinedload(Budget.category))
            .where(Budget.user_id == current_user.id)
            .order_by(Budget.id)
        )
        .scalars()
        .all()
    )
    return [_to_out(b) for b in rows]


@router.post("", response_model=BudgetOut, status_code=status.HTTP_201_CREATED)
def upsert_budget(
    payload: BudgetUpsert,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> BudgetOut:
    cat = (
        db.execute(
            select(Category).where(
                Category.name == payload.category.strip(),
                or_(Category.user_id.is_(None), Category.user_id == current_user.id),
            )
        )
        .scalar_one_or_none()
    )
    if cat is None:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid category.")

    existing = (
        db.execute(
            select(Budget)
            .options(joinedload(Budget.category))
            .where(Budget.user_id == current_user.id, Budget.category_id == cat.id)
        )
        .scalar_one_or_none()
    )
    if existing is None:
        budget = Budget(user_id=current_user.id, category_id=cat.id, limit_paise=payload.limit_paise)
        db.add(budget)
    else:
        budget = existing
        budget.limit_paise = payload.limit_paise

    db.commit()
    db.refresh(budget)
    budget.category = cat
    return _to_out(budget)


@router.patch("/{budget_id}", response_model=BudgetOut)
def update_budget(
    budget_id: int,
    payload: BudgetUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> BudgetOut:
    budget = (
        db.execute(
            select(Budget)
            .options(joinedload(Budget.category))
            .where(Budget.id == budget_id, Budget.user_id == current_user.id)
        )
        .scalar_one_or_none()
    )
    if budget is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Budget not found.")
    budget.limit_paise = payload.limit_paise
    db.commit()
    db.refresh(budget)
    _ = budget.category
    return _to_out(budget)


@router.delete("/{budget_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_budget(
    budget_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> None:
    budget = (
        db.execute(
            select(Budget).where(Budget.id == budget_id, Budget.user_id == current_user.id)
        )
        .scalar_one_or_none()
    )
    if budget is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Budget not found.")
    db.delete(budget)
    db.commit()
