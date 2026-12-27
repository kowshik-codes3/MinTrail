from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload
from app.core.auth import get_current_user
from app.core.database import get_db
from app.models.commitment import Commitment
from app.models.profile import Debt, UserProfile
from app.models.transaction import Transaction
from app.models.user import User
from app.schemas.plan import (
    DebtCreate,
    DebtOut,
    DebtUpdate,
    PlanAllocationItem,
    PlanOut,
    ProfileOut,
    ProfileUpdate,
)
from app.services.narration_parser import parse_narration
from app.services.planner import (
    CommitmentInput,
    DebtInput,
    SpendingTxInput,
    build_monthly_plan,
    suggest_monthly_salary,
)

router = APIRouter(tags=["plan"])


def _load_tx_inputs(db: Session, user_id: int) -> list[SpendingTxInput]:
    rows = (
        db.execute(
            select(Transaction)
            .options(joinedload(Transaction.category))
            .where(Transaction.user_id == user_id)
        )
        .scalars()
        .all()
    )
    out: list[SpendingTxInput] = []
    for tx in rows:
        pkey = tx.payee_key or parse_narration(tx.description).payee_key
        cat_name = tx.category.name if tx.category else "Uncategorised"
        counts = True if tx.category is None else bool(tx.category.counts_as_spending)
        out.append(
            SpendingTxInput(
                month_key=f"{tx.date.year:04d}-{tx.date.month:02d}",
                direction=tx.direction,
                amount_paise=tx.amount_paise,
                category_name=cat_name,
                counts_as_spending=counts,
                payee_key=pkey,
            )
        )
    return out


def _get_or_default_profile(db: Session, user_id: int) -> UserProfile:
    prof = db.execute(select(UserProfile).where(UserProfile.user_id == user_id)).scalar_one_or_none()
    if prof is not None:
        return prof
    return UserProfile(
        user_id=user_id,
        monthly_salary_paise=None,
        dependents=0,
        has_health_insurance=False,
        has_term_insurance=False,
        current_savings_paise=0,
        risk_level="medium",
        emergency_months=6,
    )


@router.get("/profile", response_model=ProfileOut)
def read_profile(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ProfileOut:
    prof = _get_or_default_profile(db, current_user.id)
    suggested = suggest_monthly_salary(_load_tx_inputs(db, current_user.id))
    return ProfileOut(
        monthly_salary_paise=prof.monthly_salary_paise,
        suggested_salary_paise=suggested,
        dependents=prof.dependents,
        has_health_insurance=prof.has_health_insurance,
        has_term_insurance=prof.has_term_insurance,
        current_savings_paise=prof.current_savings_paise,
        risk_level=prof.risk_level,  # type: ignore[arg-type]
        emergency_months=prof.emergency_months,
    )


@router.put("/profile", response_model=ProfileOut)
def upsert_profile(
    payload: ProfileUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ProfileOut:
    prof = db.execute(select(UserProfile).where(UserProfile.user_id == current_user.id)).scalar_one_or_none()
    if prof is None:
        prof = UserProfile(user_id=current_user.id)
        db.add(prof)
    prof.monthly_salary_paise = payload.monthly_salary_paise
    prof.dependents = payload.dependents
    prof.has_health_insurance = payload.has_health_insurance
    prof.has_term_insurance = payload.has_term_insurance
    prof.current_savings_paise = payload.current_savings_paise
    prof.risk_level = payload.risk_level
    prof.emergency_months = payload.emergency_months
    db.commit()
    db.refresh(prof)
    suggested = suggest_monthly_salary(_load_tx_inputs(db, current_user.id))
    return ProfileOut(
        monthly_salary_paise=prof.monthly_salary_paise,
        suggested_salary_paise=suggested,
        dependents=prof.dependents,
        has_health_insurance=prof.has_health_insurance,
        has_term_insurance=prof.has_term_insurance,
        current_savings_paise=prof.current_savings_paise,
        risk_level=prof.risk_level,  # type: ignore[arg-type]
        emergency_months=prof.emergency_months,
    )


@router.get("/debts", response_model=list[DebtOut])
def list_debts(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[Debt]:
    return list(
        db.execute(select(Debt).where(Debt.user_id == current_user.id).order_by(Debt.annual_rate_bps.desc(), Debt.id)).scalars().all()
    )


@router.post("/debts", response_model=DebtOut, status_code=status.HTTP_201_CREATED)
def create_debt(
    payload: DebtCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Debt:
    debt = Debt(
        user_id=current_user.id,
        name=payload.name.strip(),
        balance_paise=payload.balance_paise,
        annual_rate_bps=payload.annual_rate_bps,
        emi_paise=payload.emi_paise,
    )
    db.add(debt)
    db.commit()
    db.refresh(debt)
    return debt


@router.patch("/debts/{debt_id}", response_model=DebtOut)
def update_debt(
    debt_id: int,
    payload: DebtUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Debt:
    debt = db.execute(select(Debt).where(Debt.id == debt_id, Debt.user_id == current_user.id)).scalar_one_or_none()
    if debt is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Debt not found.")
    if payload.name is not None:
        debt.name = payload.name.strip()
    if payload.balance_paise is not None:
        debt.balance_paise = payload.balance_paise
    if payload.annual_rate_bps is not None:
        debt.annual_rate_bps = payload.annual_rate_bps
    if payload.emi_paise is not None:
        debt.emi_paise = payload.emi_paise
    db.commit()
    db.refresh(debt)
    return debt


@router.delete("/debts/{debt_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_debt(
    debt_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> None:
    debt = db.execute(select(Debt).where(Debt.id == debt_id, Debt.user_id == current_user.id)).scalar_one_or_none()
    if debt is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Debt not found.")
    db.delete(debt)
    db.commit()


@router.get("/plan", response_model=PlanOut)
def get_monthly_plan(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PlanOut:
    prof = _get_or_default_profile(db, current_user.id)
    debts = db.execute(select(Debt).where(Debt.user_id == current_user.id)).scalars().all()
    commitments = (
        db.execute(
            select(Commitment).where(
                Commitment.user_id == current_user.id,
                Commitment.status == "confirmed",
            )
        )
        .scalars()
        .all()
    )
    tx_inputs = _load_tx_inputs(db, current_user.id)

    result = build_monthly_plan(
        salary_override_paise=prof.monthly_salary_paise,
        dependents=prof.dependents,
        has_health_insurance=prof.has_health_insurance,
        has_term_insurance=prof.has_term_insurance,
        current_savings_paise=prof.current_savings_paise,
        emergency_months=prof.emergency_months,
        debts=[DebtInput(d.name, d.balance_paise, d.annual_rate_bps, d.emi_paise) for d in debts],
        confirmed_commitments=[
            CommitmentInput(c.payee_key, c.name, c.type, c.amount_paise, c.frequency)
            for c in commitments
        ],
        txs=tx_inputs,
    )
    return PlanOut(
        salary_paise=result.salary_paise,
        suggested_salary_paise=result.suggested_salary_paise,
        confirmed_commitments_paise=result.confirmed_commitments_paise,
        debt_emis_paise=result.debt_emis_paise,
        avg_other_spending_paise=result.avg_other_spending_paise,
        leftover_paise=result.leftover_paise,
        shortfall_paise=result.shortfall_paise,
        emergency_months=result.emergency_months,
        emergency_target_paise=result.emergency_target_paise,
        emergency_gap_paise=result.emergency_gap_paise,
        allocations=[PlanAllocationItem(**a.__dict__) for a in result.allocations],
        disclaimer=result.disclaimer,
    )
