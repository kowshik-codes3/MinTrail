from __future__ import annotations

import os
import tempfile
from datetime import date
from decimal import Decimal, InvalidOperation
from typing import Any
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.core.auth import get_current_user
from app.core.database import get_db
from app.models.goal import Goal
from app.models.holding import Holding
from app.models.user import User
from app.schemas.holding import CasImportOut, HoldingCreate, HoldingOut, HoldingUpdate

router = APIRouter(prefix="/holdings", tags=["holdings"])

MAX_CAS_BYTES = 10 * 1024 * 1024  # 10 MB


def _to_paise(raw: Any) -> int:
    if raw is None:
        return 0
    try:
        dec = Decimal(str(raw).replace(",", "").strip())
    except InvalidOperation:
        return 0
    paise = int((dec * 100).quantize(Decimal("1")))
    return paise if paise > 0 else 0


def _extract_cas_holdings(parsed: Any) -> list[tuple[str, str, int]]:
    """
    Extract strictly (name, holding_type, value_paise) from casparser output.
    Explicitly ignores PAN, address, email, mobile, and investor profile fields.
    """
    results: list[tuple[str, str, int]] = []
    folios = getattr(parsed, "folios", None)
    if folios is None and isinstance(parsed, dict):
        folios = parsed.get("folios", [])

    for folio in folios or []:
        schemes = getattr(folio, "schemes", None)
        if schemes is None and isinstance(folio, dict):
            schemes = folio.get("schemes", [])
        for scheme in schemes or []:
            name = getattr(scheme, "scheme", None)
            if name is None and isinstance(scheme, dict):
                name = scheme.get("scheme")
            valuation = getattr(scheme, "valuation", None)
            if valuation is None and isinstance(scheme, dict):
                valuation = scheme.get("valuation")
            val_raw = getattr(valuation, "value", None)
            if val_raw is None and isinstance(valuation, dict):
                val_raw = valuation.get("value")
            paise = _to_paise(val_raw)
            if name and paise > 0:
                results.append((str(name).strip()[:200], "MF", paise))

    return results


def _parse_cas_pdf_temp(content: bytes, password: str) -> Any:
    import casparser

    fd, tmp_path = tempfile.mkstemp(suffix=".pdf")
    try:
        with os.fdopen(fd, "wb") as handle:
            handle.write(content)
        return casparser.read_cas_pdf(tmp_path, password)
    finally:
        # Always remove temporary file immediately after parsing
        try:
            if os.path.exists(tmp_path):
                os.remove(tmp_path)
        except OSError:
            pass


def _validate_goal_ownership(db: Session, user_id: int, goal_id: int | None) -> None:
    if goal_id is None:
        return
    goal = db.execute(select(Goal).where(Goal.id == goal_id, Goal.user_id == user_id)).scalar_one_or_none()
    if goal is None:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid goal.")


@router.get("", response_model=list[HoldingOut])
def list_holdings(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[Holding]:
    return list(
        db.execute(
            select(Holding)
            .where(Holding.user_id == current_user.id)
            .order_by(Holding.value_paise.desc(), Holding.id.asc())
        )
        .scalars()
        .all()
    )


@router.post("", response_model=HoldingOut, status_code=status.HTTP_201_CREATED)
def create_holding(
    payload: HoldingCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Holding:
    _validate_goal_ownership(db, current_user.id, payload.goal_id)
    holding = Holding(
        user_id=current_user.id,
        goal_id=payload.goal_id,
        name=payload.name.strip(),
        holding_type=payload.holding_type,
        value_paise=payload.value_paise,
        source="manual",
        as_of_date=payload.as_of_date or date.today(),
    )
    db.add(holding)
    db.commit()
    db.refresh(holding)
    return holding


@router.patch("/{holding_id}", response_model=HoldingOut)
def update_holding(
    holding_id: int,
    payload: HoldingUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Holding:
    holding = (
        db.execute(select(Holding).where(Holding.id == holding_id, Holding.user_id == current_user.id))
        .scalar_one_or_none()
    )
    if holding is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Holding not found.")
    if payload.name is not None:
        holding.name = payload.name.strip()
    if payload.holding_type is not None:
        holding.holding_type = payload.holding_type
    if payload.value_paise is not None:
        holding.value_paise = payload.value_paise
    if payload.unlink_goal:
        holding.goal_id = None
    elif payload.goal_id is not None:
        _validate_goal_ownership(db, current_user.id, payload.goal_id)
        holding.goal_id = payload.goal_id
    db.commit()
    db.refresh(holding)
    return holding


@router.delete("/{holding_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_holding(
    holding_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> None:
    holding = (
        db.execute(select(Holding).where(Holding.id == holding_id, Holding.user_id == current_user.id))
        .scalar_one_or_none()
    )
    if holding is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Holding not found.")
    db.delete(holding)
    db.commit()


@router.post("/cas-import", response_model=CasImportOut)
async def import_cas_pdf(
    file: UploadFile = File(...),
    password: str = Form(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CasImportOut:
    filename = (file.filename or "").lower()
    if not filename.endswith(".pdf"):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Please upload a CAS PDF file.")

    content = await file.read(MAX_CAS_BYTES + 1)
    if not content or len(content) > MAX_CAS_BYTES:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="CAS PDF must be non-empty and under 10 MB.")

    try:
        parsed = _parse_cas_pdf_temp(content, password)
    except Exception:
        # Never leak password or PDF internals in error messages
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Could not parse CAS PDF. Check the file format and password.",
        )

    items = _extract_cas_holdings(parsed)
    today = date.today()
    total_paise = 0

    for name, htype, paise in items:
        db.add(
            Holding(
                user_id=current_user.id,
                name=name,
                holding_type=htype,
                value_paise=paise,
                source="cas",
                as_of_date=today,
            )
        )
        total_paise += paise

    db.commit()
    return CasImportOut(imported=len(items), total_value_paise=total_paise)
