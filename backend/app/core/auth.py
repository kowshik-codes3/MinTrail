from typing import Any
from fastapi import Depends, Header, HTTPException, status
from firebase_admin import auth as firebase_auth
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.models.user import User


def verify_firebase_token(authorization: str | None = Header(default=None)) -> dict[str, Any]:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing or invalid authorization header.",
        )
    token = authorization[len("Bearer "):].strip()
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing bearer token.",
        )
    try:
        return firebase_auth.verify_id_token(token)
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired ID token.",
        )


def get_current_user(
    claims: dict[str, Any] = Depends(verify_firebase_token),
    db: Session = Depends(get_db),
) -> User:
    firebase_uid = claims.get("uid") or claims.get("user_id") or claims.get("sub")
    if not firebase_uid:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token missing user identifier.",
        )

    user = db.execute(select(User).where(User.firebase_uid == firebase_uid)).scalar_one_or_none()
    if user is None:
        user = User(
            firebase_uid=firebase_uid,
            email=claims.get("email") or "",
            name=claims.get("name") or "",
        )
        db.add(user)
        db.commit()
        db.refresh(user)
    return user
