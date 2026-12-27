from typing import Literal
from pydantic import BaseModel, ConfigDict, Field

RiskLevel = Literal["low", "medium", "high"]


class ProfileUpdate(BaseModel):
    monthly_salary_paise: int | None = Field(default=None, ge=0)
    dependents: int = Field(default=0, ge=0, le=20)
    has_health_insurance: bool = False
    has_term_insurance: bool = False
    current_savings_paise: int = Field(default=0, ge=0)
    risk_level: RiskLevel = "medium"
    emergency_months: int = Field(default=6, ge=1, le=24)


class ProfileOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    monthly_salary_paise: int | None
    suggested_salary_paise: int | None
    dependents: int
    has_health_insurance: bool
    has_term_insurance: bool
    current_savings_paise: int
    risk_level: RiskLevel
    emergency_months: int


class DebtCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    balance_paise: int = Field(gt=0)
    annual_rate_bps: int = Field(ge=0, le=10000)
    emi_paise: int = Field(gt=0)


class DebtUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    balance_paise: int | None = Field(default=None, gt=0)
    annual_rate_bps: int | None = Field(default=None, ge=0, le=10000)
    emi_paise: int | None = Field(default=None, gt=0)


class DebtOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    balance_paise: int
    annual_rate_bps: int
    emi_paise: int


class PlanAllocationItem(BaseModel):
    step: int
    kind: Literal["debt", "insurance", "emergency", "goals"]
    title: str
    suggested_paise: int
    explanation: str
    status: Literal["action", "reminder", "done", "skipped"]


class PlanOut(BaseModel):
    salary_paise: int
    suggested_salary_paise: int | None
    confirmed_commitments_paise: int
    debt_emis_paise: int
    avg_other_spending_paise: int
    leftover_paise: int
    shortfall_paise: int
    emergency_months: int
    emergency_target_paise: int
    emergency_gap_paise: int
    allocations: list[PlanAllocationItem]
    disclaimer: str
