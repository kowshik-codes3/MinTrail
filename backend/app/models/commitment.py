from datetime import date as DateValue, datetime
from sqlalchemy import BigInteger, CheckConstraint, Date, DateTime, ForeignKey, Integer, String, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column
from app.core.database import Base


class Commitment(Base):
    __tablename__ = "commitments"
    __table_args__ = (
        UniqueConstraint("user_id", "payee_key", name="uq_commitments_user_payee"),
        CheckConstraint("amount_paise > 0", name="ck_commitments_amount_paise_positive"),
        CheckConstraint("frequency IN ('weekly', 'monthly', 'quarterly', 'yearly')", name="ck_commitments_frequency"),
        CheckConstraint("status IN ('suggested', 'confirmed', 'dismissed', 'ended')", name="ck_commitments_status"),
        CheckConstraint("type IN ('Subscription', 'EMI', 'Rent', 'Insurance', 'SIP', 'Other')", name="ck_commitments_type"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    payee_key: Mapped[str] = mapped_column(String(120), nullable=False)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    type: Mapped[str] = mapped_column(String(30), nullable=False, default="Other", server_default="Other")
    amount_paise: Mapped[int] = mapped_column(BigInteger, nullable=False)
    frequency: Mapped[str] = mapped_column(String(20), nullable=False, default="monthly", server_default="monthly")
    next_due_date: Mapped[DateValue] = mapped_column(Date, nullable=False)
    anchor_day: Mapped[int] = mapped_column(Integer, nullable=False, default=1, server_default="1")
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="suggested", server_default="suggested")
    confidence: Mapped[str] = mapped_column(String(20), nullable=False, default="likely", server_default="likely")
    last_paid_date: Mapped[DateValue | None] = mapped_column(Date, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
