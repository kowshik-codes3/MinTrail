from datetime import date as DateValue, datetime
from sqlalchemy import BigInteger, CheckConstraint, Date, DateTime, ForeignKey, Integer, String, func
from sqlalchemy.orm import Mapped, mapped_column
from app.core.database import Base


class Holding(Base):
    """
    Stores ONLY holding name, type, value (integer paise), source, and optional goal link.
    Never stores PAN, address, email, phone, or CAS password.
    """
    __tablename__ = "holdings"
    __table_args__ = (
        CheckConstraint("value_paise > 0", name="ck_holdings_value_positive"),
        CheckConstraint("holding_type IN ('MF', 'Stock', 'FD', 'PF', 'Gold', 'Other')", name="ck_holdings_type"),
        CheckConstraint("source IN ('cas', 'manual')", name="ck_holdings_source"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    goal_id: Mapped[int | None] = mapped_column(ForeignKey("goals.id", ondelete="SET NULL"), nullable=True, index=True)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    holding_type: Mapped[str] = mapped_column(String(20), nullable=False, default="Other", server_default="Other")
    value_paise: Mapped[int] = mapped_column(BigInteger, nullable=False)
    source: Mapped[str] = mapped_column(String(20), nullable=False, default="manual", server_default="manual")
    as_of_date: Mapped[DateValue] = mapped_column(Date, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
