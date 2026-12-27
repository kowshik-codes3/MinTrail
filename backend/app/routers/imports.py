import json
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy import or_, select
from sqlalchemy.orm import Session, joinedload
from app.core.auth import get_current_user
from app.core.database import get_db
from app.models.category import Category
from app.models.payee_label import PayeeLabel
from app.models.transaction import Transaction
from app.models.user import User
from app.schemas.imports import ColumnMappingSchema, ImportConfirmOut, ImportPreviewOut, PreviewRowOut
from app.services.statement_parser import ColumnMapping, MAX_FILE_BYTES, StatementParseError, validate_file_meta
from app.services.statement_pipeline import DEFAULT_UNCATEGORISED, ExistingTxKey, run_statement_pipeline

router = APIRouter(prefix="/imports", tags=["imports"])


def _parse_mapping_override(raw_mapping: str | None) -> ColumnMapping | None:
    if not raw_mapping or not raw_mapping.strip():
        return None
    try:
        data = json.loads(raw_mapping)
        parsed = ColumnMappingSchema.model_validate(data)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid column mapping payload.",
        ) from exc
    return ColumnMapping(
        date=parsed.date or None,
        description=parsed.description or None,
        debit=parsed.debit or None,
        credit=parsed.credit or None,
        amount=parsed.amount or None,
        balance=parsed.balance or None,
        reference=parsed.reference or None,
    )


async def _read_upload_bytes(upload: UploadFile) -> tuple[str, bytes]:
    filename = upload.filename or ""
    content = await upload.read(MAX_FILE_BYTES + 1)
    try:
        validate_file_meta(filename, len(content))
    except StatementParseError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    return filename, content


def load_user_labels(db: Session, user_id: int) -> dict[tuple[str, str | None], str]:
    label_rows = (
        db.execute(
            select(PayeeLabel)
            .options(joinedload(PayeeLabel.category))
            .where(PayeeLabel.user_id == user_id)
        )
        .scalars()
        .all()
    )
    return {
        (label.pattern, label.direction): label.category.name
        for label in label_rows
        if label.category is not None
    }


def _load_user_context(db: Session, user_id: int) -> tuple[list[ExistingTxKey], dict[tuple[str, str | None], str]]:
    existing_rows = db.execute(
        select(
            Transaction.date,
            Transaction.amount_paise,
            Transaction.direction,
            Transaction.reference_no,
            Transaction.balance_paise,
        ).where(Transaction.user_id == user_id)
    ).all()
    existing_keys = [
        ExistingTxKey(
            date=row.date,
            amount_paise=row.amount_paise,
            direction=row.direction,
            reference_no=row.reference_no,
            balance_paise=row.balance_paise,
        )
        for row in existing_rows
    ]
    return existing_keys, load_user_labels(db, user_id)


@router.post("/preview", response_model=ImportPreviewOut)
async def preview_import(
    file: UploadFile = File(...),
    mapping: str | None = Form(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ImportPreviewOut:
    filename, content = await _read_upload_bytes(file)
    override = _parse_mapping_override(mapping)
    existing_keys, user_labels = _load_user_context(db, current_user.id)

    try:
        result = run_statement_pipeline(
            filename=filename,
            content=content,
            existing=existing_keys,
            user_labels=user_labels,
            override_mapping=override,
        )
    except StatementParseError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    return ImportPreviewOut(
        headers=result.headers,
        guessed_mapping=ColumnMappingSchema(**result.guessed_mapping.to_dict()),
        active_mapping=ColumnMappingSchema(**result.active_mapping.to_dict()),
        rows=[
            PreviewRowOut(
                row_number=r.row_number,
                date=r.date,
                description=r.description,
                amount_paise=r.amount_paise,
                direction=r.direction,  # type: ignore[arg-type]
                balance_paise=r.balance_paise,
                reference_no=r.reference_no,
                category=r.category,
                balance_mismatch=r.balance_mismatch,
                is_duplicate=r.is_duplicate,
                status=r.status,  # type: ignore[arg-type]
            )
            for r in result.rows
        ],
        total_count=len(result.rows),
        new_count=result.new_count,
        duplicate_count=result.duplicate_count,
        flagged_count=result.flagged_count,
        uncategorised_count=result.uncategorised_count,
    )


@router.post("/confirm", response_model=ImportConfirmOut)
async def confirm_import(
    file: UploadFile = File(...),
    mapping: str | None = Form(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ImportConfirmOut:
    filename, content = await _read_upload_bytes(file)
    override = _parse_mapping_override(mapping)
    existing_keys, user_labels = _load_user_context(db, current_user.id)

    try:
        result = run_statement_pipeline(
            filename=filename,
            content=content,
            existing=existing_keys,
            user_labels=user_labels,
            override_mapping=override,
        )
    except StatementParseError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    categories_map = {
        cat.name: cat.id
        for cat in db.execute(
            select(Category).where(or_(Category.user_id.is_(None), Category.user_id == current_user.id))
        ).scalars().all()
    }
    uncat_id = categories_map.get(DEFAULT_UNCATEGORISED)

    to_insert = [r for r in result.rows if not r.is_duplicate]
    imported = 0
    uncategorised = 0
    flagged = 0

    try:
        for row in to_insert:
            cat_id = categories_map.get(row.category, uncat_id)
            if row.category == DEFAULT_UNCATEGORISED or cat_id == uncat_id:
                uncategorised += 1
            if row.balance_mismatch:
                flagged += 1
            db.add(
                Transaction(
                    user_id=current_user.id,
                    date=row.date,
                    amount_paise=row.amount_paise,
                    direction=row.direction,
                    description=row.description,
                    category_id=cat_id,
                    reference_no=row.reference_no,
                    balance_paise=row.balance_paise,
                    source="statement",
                    upi_type=row.upi_type,
                    payee_name=row.payee_name,
                    payee_key=row.payee_key,
                    note_hint=row.note_hint,
                    is_mandate=row.is_mandate,
                    category_source=row.category_source,
                )
            )
            imported += 1
        db.commit()
    except Exception as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not save imported transactions.",
        ) from exc

    return ImportConfirmOut(
        imported=imported,
        skipped=result.duplicate_count,
        uncategorised=uncategorised,
        flagged=flagged,
    )
