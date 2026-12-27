from collections import defaultdict
from datetime import date
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload
from app.core.auth import get_current_user
from app.core.database import get_db
from app.models.commitment import Commitment
from app.models.transaction import Transaction
from app.models.user import User
from app.schemas.commitment import (
    CommitmentCreate,
    CommitmentOut,
    CommitmentsListOut,
    CommitmentUpdate,
    DetectCommitmentsOut,
)
from app.services.commitments_detector import (
    DebitEntry,
    compute_due_state,
    detect_commitments,
    monthly_equivalent_paise,
    yearly_equivalent_paise,
)
from app.services.narration_parser import make_payee_key, parse_narration

router = APIRouter(prefix="/commitments", tags=["commitments"])


def _load_debit_history(db: Session, user_id: int) -> tuple[list[DebitEntry], dict[str, list[date]], date | None]:
    rows = (
        db.execute(
            select(Transaction)
            .options(joinedload(Transaction.category))
            .where(Transaction.user_id == user_id, Transaction.direction == "debit")
            .order_by(Transaction.date.asc())
        )
        .scalars()
        .all()
    )
    entries: list[DebitEntry] = []
    paid_dates_by_key: dict[str, list[date]] = defaultdict(list)
    latest_date: date | None = None

    for tx in rows:
        parsed = parse_narration(tx.description, existing_ref=tx.reference_no)
        pkey = tx.payee_key or parsed.payee_key
        pname = tx.payee_name or parsed.payee_name
        cat_name = tx.category.name if tx.category else "Uncategorised"
        entries.append(
            DebitEntry(
                date=tx.date,
                amount_paise=tx.amount_paise,
                payee_key=pkey,
                payee_name=pname,
                description=tx.description,
                category=cat_name,
                is_mandate=bool(tx.is_mandate or parsed.is_mandate),
            )
        )
        if pkey:
            paid_dates_by_key[pkey].append(tx.date)
        if latest_date is None or tx.date > latest_date:
            latest_date = tx.date

    return entries, paid_dates_by_key, latest_date


def _to_out(
    c: Commitment,
    today: date,
    latest_tx_date: date | None,
    paid_dates_by_key: dict[str, list[date]],
) -> CommitmentOut:
    due_state = compute_due_state(
        next_due_date=c.next_due_date,
        amount_paise=c.amount_paise,
        today=today,
        latest_tx_date=latest_tx_date,
        matching_paid_dates=paid_dates_by_key.get(c.payee_key, []),
    )
    return CommitmentOut(
        id=c.id,
        payee_key=c.payee_key,
        name=c.name,
        type=c.type,  # type: ignore[arg-type]
        amount_paise=c.amount_paise,
        frequency=c.frequency,  # type: ignore[arg-type]
        next_due_date=c.next_due_date,
        status=c.status,  # type: ignore[arg-type]
        confidence=c.confidence,
        last_paid_date=c.last_paid_date,
        due_state=due_state,  # type: ignore[arg-type]
        monthly_equivalent_paise=monthly_equivalent_paise(c.amount_paise, c.frequency),
        yearly_equivalent_paise=yearly_equivalent_paise(c.amount_paise, c.frequency),
    )


def build_commitments_summary(
    db: Session,
    user_id: int,
    include_dismissed: bool = False,
) -> CommitmentsListOut:
    entries, paid_dates_by_key, latest_tx_date = _load_debit_history(db, user_id)
    insufficient_history = (
        len(entries) == 0 or (max(e.date for e in entries) - min(e.date for e in entries)).days < 25
    )

    rows = (
        db.execute(
            select(Commitment)
            .where(Commitment.user_id == user_id)
            .order_by(Commitment.next_due_date.asc(), Commitment.id.asc())
        )
        .scalars()
        .all()
    )
    today = date.today()
    items: list[CommitmentOut] = []
    monthly_spending = 0
    yearly_spending = 0
    monthly_sip = 0
    yearly_sip = 0
    due_7 = 0
    due_30 = 0
    overdue = 0

    for c in rows:
        if not include_dismissed and c.status == "dismissed":
            continue
        out = _to_out(c, today, latest_tx_date, paid_dates_by_key)
        items.append(out)

        if c.status == "confirmed":
            if c.type == "SIP":
                monthly_sip += out.monthly_equivalent_paise
                yearly_sip += out.yearly_equivalent_paise
            else:
                monthly_spending += out.monthly_equivalent_paise
                yearly_spending += out.yearly_equivalent_paise

            if out.due_state == "due_7":
                due_7 += 1
            elif out.due_state == "due_30":
                due_30 += 1
            elif out.due_state == "overdue":
                overdue += 1

    return CommitmentsListOut(
        items=items,
        monthly_spending_paise=monthly_spending,
        yearly_spending_paise=yearly_spending,
        monthly_sip_paise=monthly_sip,
        yearly_sip_paise=yearly_sip,
        due_7_count=due_7,
        due_30_count=due_30,
        overdue_count=overdue,
        insufficient_history=insufficient_history,
        latest_tx_date=latest_tx_date,
    )


@router.get("", response_model=CommitmentsListOut)
def list_commitments(
    include_dismissed: bool = Query(default=False),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CommitmentsListOut:
    return build_commitments_summary(db, current_user.id, include_dismissed=include_dismissed)


@router.post("/detect", response_model=DetectCommitmentsOut)
def run_detection(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DetectCommitmentsOut:
    entries, _paid_dates, _latest = _load_debit_history(db, current_user.id)
    result = detect_commitments(entries)

    existing_map = {
        c.payee_key: c
        for c in db.execute(select(Commitment).where(Commitment.user_id == current_user.id)).scalars().all()
    }

    added = 0
    updated = 0
    for d in result.commitments:
        existing = existing_map.get(d.payee_key)
        if existing is None:
            db.add(
                Commitment(
                    user_id=current_user.id,
                    payee_key=d.payee_key,
                    name=d.name,
                    type=d.type,
                    amount_paise=d.amount_paise,
                    frequency=d.frequency,
                    next_due_date=d.next_due_date,
                    anchor_day=d.anchor_day,
                    status="suggested",
                    confidence=d.confidence,
                    last_paid_date=d.last_paid_date,
                )
            )
            added += 1
        elif existing.status == "suggested":
            # Only refresh still-suggested items; NEVER resurrect dismissed/ended or overwrite confirmed
            existing.amount_paise = d.amount_paise
            existing.frequency = d.frequency
            existing.next_due_date = d.next_due_date
            existing.last_paid_date = d.last_paid_date
            existing.confidence = d.confidence
            updated += 1

    db.commit()
    return DetectCommitmentsOut(
        added_count=added,
        updated_count=updated,
        insufficient_history=result.insufficient_history,
    )


@router.post("", response_model=CommitmentOut, status_code=status.HTTP_201_CREATED)
def create_commitment(
    payload: CommitmentCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CommitmentOut:
    payee_key = make_payee_key(payload.name)
    if not payee_key:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid name.")

    existing = (
        db.execute(
            select(Commitment).where(
                Commitment.user_id == current_user.id,
                Commitment.payee_key == payee_key,
            )
        )
        .scalar_one_or_none()
    )
    if existing is not None:
        existing.name = payload.name.strip()
        existing.type = payload.type
        existing.amount_paise = payload.amount_paise
        existing.frequency = payload.frequency
        existing.next_due_date = payload.next_due_date
        existing.anchor_day = payload.next_due_date.day
        existing.status = "confirmed"
        existing.confidence = "manual"
        commitment = existing
    else:
        commitment = Commitment(
            user_id=current_user.id,
            payee_key=payee_key,
            name=payload.name.strip(),
            type=payload.type,
            amount_paise=payload.amount_paise,
            frequency=payload.frequency,
            next_due_date=payload.next_due_date,
            anchor_day=payload.next_due_date.day,
            status="confirmed",
            confidence="manual",
        )
        db.add(commitment)

    db.commit()
    db.refresh(commitment)
    _entries, paid_dates_by_key, latest_tx_date = _load_debit_history(db, current_user.id)
    return _to_out(commitment, date.today(), latest_tx_date, paid_dates_by_key)


@router.patch("/{commitment_id}", response_model=CommitmentOut)
def update_commitment(
    commitment_id: int,
    payload: CommitmentUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CommitmentOut:
    commitment = (
        db.execute(
            select(Commitment).where(
                Commitment.id == commitment_id,
                Commitment.user_id == current_user.id,
            )
        )
        .scalar_one_or_none()
    )
    if commitment is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Commitment not found.")

    if payload.name is not None:
        commitment.name = payload.name.strip()
    if payload.type is not None:
        commitment.type = payload.type
    if payload.amount_paise is not None:
        commitment.amount_paise = payload.amount_paise
    if payload.frequency is not None:
        commitment.frequency = payload.frequency
    if payload.next_due_date is not None:
        commitment.next_due_date = payload.next_due_date
        commitment.anchor_day = payload.next_due_date.day
    if payload.status is not None:
        commitment.status = payload.status
        if payload.status == "confirmed":
            commitment.confidence = "manual"

    db.commit()
    db.refresh(commitment)
    _entries, paid_dates_by_key, latest_tx_date = _load_debit_history(db, current_user.id)
    return _to_out(commitment, date.today(), latest_tx_date, paid_dates_by_key)


@router.delete("/{commitment_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_commitment(
    commitment_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> None:
    commitment = (
        db.execute(
            select(Commitment).where(
                Commitment.id == commitment_id,
                Commitment.user_id == current_user.id,
            )
        )
        .scalar_one_or_none()
    )
    if commitment is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Commitment not found.")
    db.delete(commitment)
    db.commit()
