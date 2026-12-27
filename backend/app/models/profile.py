from datetime import datetime
from sqlalchemy import BigInteger, Boolean, CheckConstraint, DateTime, ForeignKey, Integer, String, func
from sqlalchemy.orm import Mapped, mapped_column
from app.core.database import Base


class UserProfile(Base):
    __tablename__ = "user_profiles"
    __table_args__ = (
        CheckConstraint("risk_level IN ('low', 'medium', 'high')", name="ck_user_profiles_risk_level"),
        CheckConstraint("emergency_months >= 1 AND emergency_months <= 24", name="ck_user_profiles_emergency_months"),
        CheckConstraint("dependents >= 0", name="ck_user_profiles_dependents"),
    )

    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    monthly_salary_paise: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    dependents: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    has_health_insurance: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default="false")
    has_term_insurance: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default="false")
    current_savings_paise: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0, server_default="0")
    risk_level: Mapped[str] = mapped_column(String(16), nullable=False, default="medium", server_default="medium")
    emergency_months: Mapped[int] = mapped_column(Integer, nullable=False, default=6, server_default="6")
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )


class Debt(Base):
    __tablename__ = "debts"
    __table_args__ = (
        CheckConstraint("balance_paise > 0", name="ck_debts_balance_positive"),
        CheckConstraint("emi_paise > 0", name="ck_debts_emi_positive"),
        CheckConstraint("annual_rate_bps >= 0", name="ck_debts_rate_non_negative"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    balance_paise: Mapped[int] = mapped_column(BigInteger, nullable=False)
    annual_rate_bps: Mapped[int] = mapped_column(Integer, nullable=False)  # e.g., 1200 = 12.00%
    emi_paise: Mapped[int] = mapped_column(BigInteger, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
