from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import or_, select
from sqlalchemy.orm import Session
from app.core.auth import get_current_user
from app.core.database import get_db
from app.models.category import Category
from app.models.user import User
from app.schemas.category import CategoryCreate, CategoryOut

router = APIRouter(tags=["categories"])


@router.get("/categories", response_model=list[CategoryOut])
def list_categories(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[Category]:
    return list(
        db.execute(
            select(Category)
            .where(or_(Category.user_id.is_(None), Category.user_id == current_user.id))
            .order_by(Category.id)
        )
        .scalars()
        .all()
    )


@router.post("/categories", response_model=CategoryOut, status_code=status.HTTP_201_CREATED)
def create_category(
    payload: CategoryCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Category:
    name = payload.name.strip()
    if not name:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Category name is required.")

    existing = db.execute(select(Category).where(Category.name == name)).scalar_one_or_none()
    if existing is not None:
        if existing.user_id is None or existing.user_id == current_user.id:
            return existing
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Category name already exists.")

    cat = Category(
        name=name,
        counts_as_spending=payload.counts_as_spending,
        user_id=current_user.id,
    )
    db.add(cat)
    db.commit()
    db.refresh(cat)
    return cat
