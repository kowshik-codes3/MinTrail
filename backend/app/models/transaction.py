from datetime import date as DateValue, datetime
from sqlalchemy import BigInteger, Boolean, CheckConstraint, Date, DateTime, ForeignKey, Integer, String, func
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.core.database import Base


class Transaction(Base):
    __tablename__ = "transactions"
    __table_args__ = (
        CheckConstraint("amount_paise > 0", name="ck_transactions_amount_paise_positive"),
        CheckConstraint("direction IN ('debit', 'credit')", name="ck_transactions_direction"),
        CheckConstraint("source IN ('manual', 'statement', 'gmail')", name="ck_transactions_source"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    household_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    date: Mapped[DateValue] = mapped_column(Date, nullable=False, index=True)
    amount_paise: Mapped[int] = mapped_column(BigInteger, nullable=False)
    direction: Mapped[str] = mapped_column(String(10), nullable=False)
    description: Mapped[str] = mapped_column(String(255), nullable=False)
    category_id: Mapped[int | None] = mapped_column(ForeignKey("categories.id", ondelete="SET NULL"), nullable=True)
    reference_no: Mapped[str | None] = mapped_column(String(120), nullable=True)
    balance_paise: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    source: Mapped[str] = mapped_column(String(20), nullable=False, default="manual", server_default="manual")
    upi_type: Mapped[str | None] = mapped_column(String(8), nullable=True)
    payee_name: Mapped[str | None] = mapped_column(String(200), nullable=True)
    payee_key: Mapped[str | None] = mapped_column(String(120), nullable=True, index=True)
    note_hint: Mapped[str | None] = mapped_column(String(120), nullable=True)
    is_mandate: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default="false")
    category_source: Mapped[str] = mapped_column(
        String(20), nullable=False, default="default", server_default="default"
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    user = relationship("User", back_populates="transactions")
    category = relationship("Category", back_populates="transactions")
