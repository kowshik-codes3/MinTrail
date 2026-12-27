from datetime import date as DateValue
import math
from typing import Literal
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import case, func, literal, or_, select
from sqlalchemy.orm import Session, joinedload
from app.core.auth import get_current_user
from app.core.database import get_db
from app.models.category import Category
from app.models.payee_label import PayeeLabel
from app.models.transaction import Transaction
from app.models.user import User
from app.schemas.transaction import (
    ParsedFiltersOut,
    SearchChipOut,
    SearchSuggestionOut,
    TransactionCreate,
    TransactionOut,
    TransactionSearchResponse,
    TransactionUpdate,
)
from app.services.narration_parser import parse_narration
from app.services.search_parser import (
    _format_date_label,
    _format_paise_short,
    parse_search_query,
)

router = APIRouter(tags=["transactions"])

FUZZY_THRESHOLD = 0.3


def to_out(tx: Transaction, match_type: Literal["exact", "partial", "fuzzy"] | None = None) -> TransactionOut:
    return TransactionOut(
        id=tx.id,
        date=tx.date,
        amount_paise=tx.amount_paise,
        direction=tx.direction,  # type: ignore[arg-type]
        description=tx.description,
        category_id=tx.category_id,
        category=tx.category.name if tx.category else "Uncategorised",
        reference_no=tx.reference_no,
        balance_paise=tx.balance_paise,
        source=tx.source,  # type: ignore[arg-type]
        upi_type=tx.upi_type,
        payee_name=tx.payee_name,
        payee_key=tx.payee_key,
        note_hint=tx.note_hint,
        is_mandate=bool(tx.is_mandate),
        category_source=tx.category_source or "default",
        created_at=tx.created_at,
        match_type=match_type,
    )


def _find_category(db: Session, user_id: int, name: str | None = None, category_id: int | None = None) -> Category | None:
    query = select(Category).where(or_(Category.user_id.is_(None), Category.user_id == user_id))
    if category_id is not None:
        return db.execute(query.where(Category.id == category_id)).scalar_one_or_none()
    if name:
        return db.execute(query.where(Category.name == name)).scalar_one_or_none()
    return None


@router.get("/transactions", response_model=list[TransactionOut])
def list_transactions(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[TransactionOut]:
    rows = (
        db.execute(
            select(Transaction)
            .options(joinedload(Transaction.category))
            .where(Transaction.user_id == current_user.id)
            .order_by(Transaction.date.desc(), Transaction.id.desc())
        )
        .scalars()
        .all()
    )
    return [to_out(tx) for tx in rows]


@router.get("/transactions/suggestions", response_model=SearchSuggestionOut)
def get_search_suggestions(
    q: str = Query(default="", max_length=120),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SearchSuggestionOut:
    term = q.strip()
    is_pg = db.bind is not None and db.bind.dialect.name == "postgresql"

    payee_query = (
        select(Transaction.payee_name)
        .where(
            Transaction.user_id == current_user.id,
            Transaction.payee_name.is_not(None),
            Transaction.payee_name != "",
        )
        .distinct()
    )
    cat_query = select(Category.name).where(
        or_(Category.user_id.is_(None), Category.user_id == current_user.id)
    )

    if term:
        pattern = f"%{term}%"
        if is_pg:
            payee_query = payee_query.where(
                or_(
                    Transaction.payee_name.ilike(pattern),
                    func.similarity(Transaction.payee_name, term) >= 0.25,
                )
            )
            cat_query = cat_query.where(
                or_(
                    Category.name.ilike(pattern),
                    func.similarity(Category.name, term) >= 0.25,
                )
            )
        else:
            payee_query = payee_query.where(Transaction.payee_name.ilike(pattern))
            cat_query = cat_query.where(Category.name.ilike(pattern))

    payees = [row[0] for row in db.execute(payee_query.order_by(Transaction.payee_name).limit(8)).all()]
    categories = [row[0] for row in db.execute(cat_query.order_by(Category.name).limit(8)).all()]
    return SearchSuggestionOut(payees=payees, categories=categories)


@router.get("/transactions/search", response_model=TransactionSearchResponse)
def search_transactions(
    q: str | None = Query(default=None, max_length=250),
    date_from: DateValue | None = Query(default=None),
    date_to: DateValue | None = Query(default=None),
    amount_min_paise: int | None = Query(default=None, ge=0),
    amount_max_paise: int | None = Query(default=None, ge=0),
    category: str | None = Query(default=None, max_length=80),
    direction: Literal["debit", "credit"] | None = Query(default=None),
    payee: str | None = Query(default=None, max_length=120),
    recurring: bool | None = Query(default=None),
    sort: Literal["relevance", "date_desc", "date_asc", "amount_desc", "amount_asc"] | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=10, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> TransactionSearchResponse:
    user_cat_names = [
        row[0]
        for row in db.execute(
            select(Category.name).where(
                or_(Category.user_id.is_(None), Category.user_id == current_user.id)
            )
        ).all()
    ]
    parsed = parse_search_query(q, available_categories=user_cat_names)

    eff_text = parsed.text.strip()
    eff_date_from = date_from if date_from is not None else parsed.date_from
    eff_date_to = date_to if date_to is not None else parsed.date_to
    eff_amount_min = amount_min_paise if amount_min_paise is not None else parsed.amount_min_paise
    eff_amount_max = amount_max_paise if amount_max_paise is not None else parsed.amount_max_paise
    eff_direction = direction if direction is not None else parsed.direction
    eff_category = category.strip() if category and category.strip() else parsed.category
    eff_payee = payee.strip() if payee and payee.strip() else None
    eff_recurring = recurring if recurring is not None else parsed.recurring

    # Build normalized chips reflecting the actual active filters.
    chips: list[SearchChipOut] = []
    if eff_date_from or eff_date_to:
        chips.append(SearchChipOut(key="date", label="Date", value=_format_date_label(eff_date_from, eff_date_to)))
    if eff_amount_min is not None and eff_amount_max is not None:
        chips.append(
            SearchChipOut(
                key="amount",
                label="Amount",
                value=f"{_format_paise_short(eff_amount_min)} – {_format_paise_short(eff_amount_max)}",
            )
        )
    elif eff_amount_min is not None:
        chips.append(SearchChipOut(key="amount_min", label="Amount", value=f"≥ {_format_paise_short(eff_amount_min)}"))
    elif eff_amount_max is not None:
        chips.append(SearchChipOut(key="amount_max", label="Amount", value=f"≤ {_format_paise_short(eff_amount_max)}"))
    if eff_direction:
        chips.append(SearchChipOut(key="direction", label="Type", value="Debit" if eff_direction == "debit" else "Credit"))
    if eff_category:
        chips.append(SearchChipOut(key="category", label="Category", value=eff_category))
    if eff_payee:
        chips.append(SearchChipOut(key="payee", label="Payee", value=eff_payee))
    if eff_recurring is True:
        chips.append(SearchChipOut(key="recurring", label="Recurring", value="Yes"))
    elif eff_recurring is False:
        chips.append(SearchChipOut(key="recurring", label="Recurring", value="No"))

    is_pg = db.bind is not None and db.bind.dialect.name == "postgresql"
    cat_name_col = func.coalesce(Category.name, "Uncategorised")

    conditions = [Transaction.user_id == current_user.id]
    if eff_date_from is not None:
        conditions.append(Transaction.date >= eff_date_from)
    if eff_date_to is not None:
        conditions.append(Transaction.date <= eff_date_to)
    if eff_amount_min is not None:
        conditions.append(Transaction.amount_paise >= eff_amount_min)
    if eff_amount_max is not None:
        conditions.append(Transaction.amount_paise <= eff_amount_max)
    if eff_direction is not None:
        conditions.append(Transaction.direction == eff_direction)
    if eff_category is not None:
        conditions.append(func.lower(cat_name_col) == eff_category.lower())
    if eff_payee is not None:
        p_like = f"%{eff_payee}%"
        conditions.append(
            or_(
                Transaction.payee_name.ilike(p_like),
                Transaction.payee_key.ilike(p_like),
                Transaction.description.ilike(p_like),
            )
        )
    if eff_recurring is not None:
        conditions.append(Transaction.is_mandate.is_(eff_recurring))

    match_rank_expr = literal(0)
    sim_score_expr = literal(0.0)

    if eff_text:
        lower_term = eff_text.lower()
        like_term = f"%{eff_text}%"
        exact_cond = or_(
            func.lower(func.coalesce(Transaction.payee_name, "")) == lower_term,
            func.lower(func.coalesce(Transaction.payee_key, "")) == lower_term,
            func.lower(cat_name_col) == lower_term,
            func.lower(func.coalesce(Transaction.reference_no, "")) == lower_term,
        )
        partial_cond = or_(
            Transaction.payee_name.ilike(like_term),
            Transaction.payee_key.ilike(like_term),
            Transaction.description.ilike(like_term),
            Transaction.note_hint.ilike(like_term),
            Transaction.reference_no.ilike(like_term),
            cat_name_col.ilike(like_term),
        )

        if is_pg:
            fuzzy_sim = func.greatest(
                func.word_similarity(lower_term, func.lower(func.coalesce(Transaction.payee_name, ""))),
                func.word_similarity(lower_term, func.lower(func.coalesce(Transaction.payee_key, ""))),
                func.word_similarity(lower_term, func.lower(func.coalesce(Transaction.description, ""))),
                func.word_similarity(lower_term, func.lower(func.coalesce(Transaction.note_hint, ""))),
                func.word_similarity(lower_term, func.lower(cat_name_col)),
                func.similarity(lower_term, func.lower(func.coalesce(Transaction.payee_name, ""))),
                func.similarity(lower_term, func.lower(func.coalesce(Transaction.payee_key, ""))),
            )
            fuzzy_cond = fuzzy_sim >= FUZZY_THRESHOLD
            conditions.append(or_(exact_cond, partial_cond, fuzzy_cond))
            match_rank_expr = case(
                (exact_cond, 3),
                (partial_cond, 2),
                (fuzzy_cond, 1),
                else_=0,
            )
            sim_score_expr = fuzzy_sim
        else:
            conditions.append(or_(exact_cond, partial_cond))
            match_rank_expr = case(
                (exact_cond, 3),
                (partial_cond, 2),
                else_=0,
            )

    # Aggregate totals across ALL matching transactions (before pagination).
    agg_stmt = (
        select(
            func.count(Transaction.id),
            func.coalesce(
                func.sum(case((Transaction.direction == "debit", Transaction.amount_paise), else_=0)),
                0,
            ),
            func.coalesce(
                func.sum(case((Transaction.direction == "credit", Transaction.amount_paise), else_=0)),
                0,
            ),
        )
        .select_from(Transaction)
        .outerjoin(Category, Transaction.category_id == Category.id)
        .where(*conditions)
    )
    total_count, total_spent_paise, total_received_paise = db.execute(agg_stmt).one()
    total_count = int(total_count or 0)
    total_spent_paise = int(total_spent_paise or 0)
    total_received_paise = int(total_received_paise or 0)
    total_pages = max(1, math.ceil(total_count / page_size)) if total_count else 1
    safe_page = min(page, total_pages)
    offset = (safe_page - 1) * page_size

    eff_sort = sort or ("relevance" if eff_text else "date_desc")
    if eff_sort == "relevance" and eff_text:
        order_clauses = [match_rank_expr.desc(), sim_score_expr.desc(), Transaction.date.desc(), Transaction.id.desc()]
    elif eff_sort == "date_asc":
        order_clauses = [Transaction.date.asc(), Transaction.id.asc()]
    elif eff_sort == "amount_desc":
        order_clauses = [Transaction.amount_paise.desc(), Transaction.date.desc(), Transaction.id.desc()]
    elif eff_sort == "amount_asc":
        order_clauses = [Transaction.amount_paise.asc(), Transaction.date.desc(), Transaction.id.desc()]
    else:
        order_clauses = [Transaction.date.desc(), Transaction.id.desc()]

    data_stmt = (
        select(Transaction, match_rank_expr.label("match_rank"))
        .outerjoin(Category, Transaction.category_id == Category.id)
        .options(joinedload(Transaction.category))
        .where(*conditions)
        .order_by(*order_clauses)
        .offset(offset)
        .limit(page_size)
    )
    rows = db.execute(data_stmt).all()

    rank_to_type: dict[int, Literal["exact", "partial", "fuzzy"]] = {
        3: "exact",
        2: "partial",
        1: "fuzzy",
    }
    items = [
        to_out(tx, match_type=rank_to_type.get(int(rank)) if eff_text else None)
        for tx, rank in rows
    ]

    return TransactionSearchResponse(
        items=items,
        total_count=total_count,
        total_spent_paise=total_spent_paise,
        total_received_paise=total_received_paise,
        page=safe_page,
        page_size=page_size,
        total_pages=total_pages,
        parsed_filters=ParsedFiltersOut(
            text=eff_text,
            date_from=eff_date_from,
            date_to=eff_date_to,
            amount_min_paise=eff_amount_min,
            amount_max_paise=eff_amount_max,
            direction=eff_direction,  # type: ignore[arg-type]
            category=eff_category,
            payee=eff_payee,
            recurring=eff_recurring,
        ),
        chips=chips,
    )


@router.post("/transactions", response_model=TransactionOut, status_code=status.HTTP_201_CREATED)
def create_transaction(
    payload: TransactionCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> TransactionOut:
    cat: Category | None = None
    if payload.category_id is not None:
        cat = _find_category(db, current_user.id, category_id=payload.category_id)
        if cat is None:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid category.")
    elif payload.category:
        cat = _find_category(db, current_user.id, name=payload.category)

    parsed = parse_narration(payload.description, existing_ref=payload.reference_no)
    tx = Transaction(
        user_id=current_user.id,
        date=payload.date,
        amount_paise=payload.amount_paise,
        direction=payload.direction,
        description=payload.description,
        category_id=cat.id if cat else None,
        reference_no=parsed.reference_no,
        source="manual",
        upi_type=parsed.upi_type,
        payee_name=parsed.payee_name,
        payee_key=parsed.payee_key,
        note_hint=parsed.note_hint,
        is_mandate=parsed.is_mandate,
        category_source="manual",
    )
    db.add(tx)
    db.commit()
    db.refresh(tx)
    if cat is not None:
        tx.category = cat
    return to_out(tx)


@router.patch("/transactions/{transaction_id}", response_model=TransactionOut)
def update_transaction_category(
    transaction_id: int,
    payload: TransactionUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> TransactionOut:
    tx = (
        db.execute(
            select(Transaction)
            .options(joinedload(Transaction.category))
            .where(Transaction.id == transaction_id, Transaction.user_id == current_user.id)
        )
        .scalar_one_or_none()
    )
    if tx is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Transaction not found.")

    cat = _find_category(db, current_user.id, name=payload.category)
    if cat is None:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid category.")

    tx.category_id = cat.id
    tx.category = cat
    tx.category_source = "manual"

    parsed_key = tx.payee_key or parse_narration(tx.description).payee_key
    if parsed_key:
        existing_label = (
            db.execute(
                select(PayeeLabel).where(
                    PayeeLabel.user_id == current_user.id,
                    PayeeLabel.pattern == parsed_key,
                    PayeeLabel.direction == tx.direction,
                )
            )
            .scalar_one_or_none()
        )
        if existing_label is None:
            db.add(
                PayeeLabel(
                    user_id=current_user.id,
                    pattern=parsed_key,
                    direction=tx.direction,
                    category_id=cat.id,
                )
            )
        else:
            existing_label.category_id = cat.id

    db.commit()
    db.refresh(tx)
    tx.category = cat
    return to_out(tx)
