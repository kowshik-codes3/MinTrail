import logging
from fastapi import APIRouter, Depends, HTTPException, status
from firebase_admin import auth as firebase_auth
from pydantic import BaseModel
from sqlalchemy import delete
from sqlalchemy.orm import Session
from app.core.auth import get_current_user
from app.core.database import get_db
from app.models.budget import Budget
from app.models.category import Category
from app.models.commitment import Commitment
from app.models.goal import Goal
from app.models.holding import Holding
from app.models.payee_label import PayeeLabel
from app.models.profile import Debt, UserProfile
from app.models.transaction import Transaction
from app.models.user import User
from app.schemas.user import UserOut

logger = logging.getLogger(__name__)
router = APIRouter(tags=["users"])


class DeleteAccountRequest(BaseModel):
    confirm: str


class DeleteAccountOut(BaseModel):
    deleted: bool


def delete_firebase_user(firebase_uid: str) -> None:
    """Remove the Firebase Auth user; ignore if already removed."""
    try:
        firebase_auth.delete_user(firebase_uid)
    except firebase_auth.UserNotFoundError:
        return
    except Exception as exc:
        logger.error("Failed to delete Firebase user (%s).", type(exc).__name__)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Your Mintrail data was deleted, but we could not remove your sign-in account. Please contact support.",
        )


@router.get("/me", response_model=UserOut)
def read_me(current_user: User = Depends(get_current_user)) -> User:
    return current_user


@router.delete("/me", response_model=DeleteAccountOut)
def delete_me(
    payload: DeleteAccountRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DeleteAccountOut:
    if payload.confirm.strip() != "DELETE":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail='Type "DELETE" to confirm account deletion.',
        )

    uid = current_user.firebase_uid
    user_id = current_user.id

    # Delete strictly this user's records in FK-safe order within a single transaction.
    db.execute(delete(Holding).where(Holding.user_id == user_id))
    db.execute(delete(Goal).where(Goal.user_id == user_id))
    db.execute(delete(Debt).where(Debt.user_id == user_id))
    db.execute(delete(UserProfile).where(UserProfile.user_id == user_id))
    db.execute(delete(Commitment).where(Commitment.user_id == user_id))
    db.execute(delete(Budget).where(Budget.user_id == user_id))
    db.execute(delete(PayeeLabel).where(PayeeLabel.user_id == user_id))
    db.execute(delete(Transaction).where(Transaction.user_id == user_id))
    db.execute(delete(Category).where(Category.user_id == user_id))
    db.execute(delete(User).where(User.id == user_id))
    db.commit()

    delete_firebase_user(uid)
    return DeleteAccountOut(deleted=True)
