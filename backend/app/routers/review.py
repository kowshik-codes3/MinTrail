from collections import defaultdict
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import or_, select
from sqlalchemy.orm import Session, joinedload
from app.core.auth import get_current_user
from app.core.database import get_db
from app.models.category import Category
from app.models.payee_label import PayeeLabel
from app.models.transaction import Transaction
from app.models.user import User
from app.routers.imports import load_user_labels
from app.schemas.review import (
    RecategoriseOut,
    ReviewApplyIn,
    ReviewApplyOut,
    ReviewGroupOut,
    ReviewUndoIn,
    ReviewUndoOut,
    UndoLabelSnapshot,
    UndoTxSnapshot,
)
from app.services.narration_parser import parse_narration
from app.services.statement_pipeline import DEFAULT_UNCATEGORISED, categorise_narration

router = APIRouter(prefix="/review", tags=["review"])


@router.get("/groups", response_model=list[ReviewGroupOut])
def list_review_groups(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[ReviewGroupOut]:
    rows = (
        db.execute(
            select(Transaction)
            .options(joinedload(Transaction.category))
            .where(Transaction.user_id == current_user.id)
        )
        .scalars()
        .all()
    )

    buckets: dict[tuple[str, str], dict] = defaultdict(
        lambda: {"payee_name": "", "count": 0, "total_paise": 0, "upi_type": None, "is_mandate": False}
    )

    for tx in rows:
        cat_name = tx.category.name if tx.category else DEFAULT_UNCATEGORISED
        if cat_name != DEFAULT_UNCATEGORISED:
            continue
        parsed = parse_narration(tx.description, existing_ref=tx.reference_no)
        key = tx.payee_key or parsed.payee_key or "UNKNOWN"
        bucket = buckets[(key, tx.direction)]
        if not bucket["payee_name"]:
            bucket["payee_name"] = tx.payee_name or parsed.payee_name
        bucket["count"] += 1
        bucket["total_paise"] += tx.amount_paise
        if tx.upi_type or parsed.upi_type:
            bucket["upi_type"] = tx.upi_type or parsed.upi_type
        if tx.is_mandate or parsed.is_mandate:
            bucket["is_mandate"] = True

    groups = [
        ReviewGroupOut(
            payee_key=payee_key,
            payee_name=info["payee_name"],
            direction=direction,  # type: ignore[arg-type]
            count=info["count"],
            total_paise=info["total_paise"],
            upi_type=info["upi_type"],
            is_mandate=info["is_mandate"],
        )
        for (payee_key, direction), info in buckets.items()
    ]
    groups.sort(key=lambda g: (-g.count, -g.total_paise, g.payee_name.lower()))
    return groups


@router.post("/apply", response_model=ReviewApplyOut)
def apply_review_category(
    payload: ReviewApplyIn,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ReviewApplyOut:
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

    target_keys = {(g.payee_key.upper(), g.direction) for g in payload.groups}

    user_txs = (
        db.execute(
            select(Transaction)
            .where(
                Transaction.user_id == current_user.id,
                Transaction.category_source != "manual",
            )
        )
        .scalars()
        .all()
    )

    tx_snapshots: list[UndoTxSnapshot] = []
    label_snapshots: list[UndoLabelSnapshot] = []

    try:
        for tx in user_txs:
            parsed_key = tx.payee_key or parse_narration(tx.description).payee_key
            if (parsed_key, tx.direction) not in target_keys:
                continue
            tx_snapshots.append(
                UndoTxSnapshot(
                    id=tx.id,
                    previous_category_id=tx.category_id,
                    previous_category_source=tx.category_source or "default",
                )
            )
            tx.category_id = cat.id
            tx.category_source = "manual"

        for payee_key, direction in target_keys:
            existing_label = (
                db.execute(
                    select(PayeeLabel).where(
                        PayeeLabel.user_id == current_user.id,
                        PayeeLabel.pattern == payee_key,
                        PayeeLabel.direction == direction,
                    )
                )
                .scalar_one_or_none()
            )
            label_snapshots.append(
                UndoLabelSnapshot(
                    pattern=payee_key,
                    direction=direction,
                    previous_category_id=existing_label.category_id if existing_label else None,
                )
            )
            if existing_label is None:
                db.add(
                    PayeeLabel(
                        user_id=current_user.id,
                        pattern=payee_key,
                        direction=direction,
                        category_id=cat.id,
                    )
                )
            else:
                existing_label.category_id = cat.id

        db.commit()
    except Exception as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not apply category.",
        ) from exc

    return ReviewApplyOut(
        updated_count=len(tx_snapshots),
        category=cat.name,
        tx_snapshots=tx_snapshots,
        label_snapshots=label_snapshots,
    )


@router.post("/undo", response_model=ReviewUndoOut)
def undo_review_category(
    payload: ReviewUndoIn,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ReviewUndoOut:
    restored = 0
    try:
        for snap in payload.tx_snapshots:
            tx = (
                db.execute(
                    select(Transaction).where(
                        Transaction.id == snap.id,
                        Transaction.user_id == current_user.id,
                    )
                )
                .scalar_one_or_none()
            )
            if tx is not None:
                tx.category_id = snap.previous_category_id
                tx.category_source = snap.previous_category_source
                restored += 1

        for lsnap in payload.label_snapshots:
            existing_label = (
                db.execute(
                    select(PayeeLabel).where(
                        PayeeLabel.user_id == current_user.id,
                        PayeeLabel.pattern == lsnap.pattern,
                        PayeeLabel.direction == lsnap.direction,
                    )
                )
                .scalar_one_or_none()
            )
            if lsnap.previous_category_id is None:
                if existing_label is not None:
                    db.delete(existing_label)
            elif existing_label is not None:
                existing_label.category_id = lsnap.previous_category_id
            else:
                db.add(
                    PayeeLabel(
                        user_id=current_user.id,
                        pattern=lsnap.pattern,
                        direction=lsnap.direction,
                        category_id=lsnap.previous_category_id,
                    )
                )
        db.commit()
    except Exception as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not undo category change.",
        ) from exc

    return ReviewUndoOut(restored_count=restored)


@router.post("/recategorise", response_model=RecategoriseOut)
def recategorise_transactions(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> RecategoriseOut:
    user_labels = load_user_labels(db, current_user.id)
    categories_map = {
        cat.name: cat.id
        for cat in db.execute(
            select(Category).where(or_(Category.user_id.is_(None), Category.user_id == current_user.id))
        ).scalars().all()
    }
    uncat_id = categories_map.get(DEFAULT_UNCATEGORISED)

    txs = (
        db.execute(
            select(Transaction)
            .options(joinedload(Transaction.category))
            .where(Transaction.user_id == current_user.id)
        )
        .scalars()
        .all()
    )

    total = len(txs)
    before_categorised = sum(
        1 for tx in txs if tx.category is not None and tx.category.name != DEFAULT_UNCATEGORISED
    )
    updated = 0

    for tx in txs:
        parsed = parse_narration(tx.description, existing_ref=tx.reference_no)
        tx.upi_type = parsed.upi_type
        tx.payee_name = parsed.payee_name
        tx.payee_key = parsed.payee_key
        tx.note_hint = parsed.note_hint
        tx.is_mandate = parsed.is_mandate
        if not tx.reference_no and parsed.reference_no:
            tx.reference_no = parsed.reference_no

        # Never overwrite manual choices
        if tx.category_source == "manual":
            continue

        cat_name, cat_source = categorise_narration(parsed, tx.direction, user_labels)
        new_cat_id = categories_map.get(cat_name, uncat_id)
        if tx.category_id != new_cat_id or tx.category_source != cat_source:
            tx.category_id = new_cat_id
            tx.category_source = cat_source
            updated += 1

    db.commit()

    # Recount after commit
    uncat_payees: set[tuple[str, str]] = set()
    after_categorised = 0
    for tx in txs:
        if tx.category_id is not None and tx.category_id != uncat_id:
            after_categorised += 1
        else:
            uncat_payees.add((tx.payee_key or "UNKNOWN", tx.direction))

    return RecategoriseOut(
        total_count=total,
        before_categorised=before_categorised,
        after_categorised=after_categorised,
        updated_count=updated,
        distinct_uncategorised_payees=len(uncat_payees),
    )
