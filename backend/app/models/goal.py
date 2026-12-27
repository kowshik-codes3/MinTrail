from datetime import date as DateValue, datetime
from sqlalchemy import BigInteger, CheckConstraint, Date, DateTime, ForeignKey, Integer, String, func
from sqlalchemy.orm import Mapped, mapped_column
from app.core.database import Base


class Goal(Base):
    __tablename__ = "goals"
    __table_args__ = (
        CheckConstraint("target_paise > 0", name="ck_goals_target_positive"),
        CheckConstraint("saved_paise >= 0", name="ck_goals_saved_non_negative"),
        CheckConstraint("priority IN (1, 2, 3)", name="ck_goals_priority"),
        CheckConstraint("inflation_bps >= 0", name="ck_goals_inflation_non_negative"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    target_paise: Mapped[int] = mapped_column(BigInteger, nullable=False)
    target_date: Mapped[DateValue] = mapped_column(Date, nullable=False)
    priority: Mapped[int] = mapped_column(Integer, nullable=False, default=2, server_default="2")
    saved_paise: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0, server_default="0")
    inflation_bps: Mapped[int] = mapped_column(Integer, nullable=False, default=600, server_default="600")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
