from datetime import date as DateValue
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field

CommitmentType = Literal["Subscription", "EMI", "Rent", "Insurance", "SIP", "Other"]
CommitmentFrequency = Literal["weekly", "monthly", "quarterly", "yearly"]
CommitmentStatus = Literal["suggested", "confirmed", "dismissed", "ended"]
DueState = Literal["paid", "due_7", "due_30", "overdue", "no_recent_data", "upcoming"]


class CommitmentCreate(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    type: CommitmentType = "Subscription"
    amount_paise: int = Field(gt=0)
    frequency: CommitmentFrequency = "monthly"
    next_due_date: DateValue


class CommitmentUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    type: CommitmentType | None = None
    amount_paise: int | None = Field(default=None, gt=0)
    frequency: CommitmentFrequency | None = None
    next_due_date: DateValue | None = None
    status: CommitmentStatus | None = None


class CommitmentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    payee_key: str
    name: str
    type: CommitmentType
    amount_paise: int
    frequency: CommitmentFrequency
    next_due_date: DateValue
    status: CommitmentStatus
    confidence: str
    last_paid_date: DateValue | None
    due_state: DueState
    monthly_equivalent_paise: int
    yearly_equivalent_paise: int


class CommitmentsListOut(BaseModel):
    items: list[CommitmentOut]
    monthly_spending_paise: int
    yearly_spending_paise: int
    monthly_sip_paise: int
    yearly_sip_paise: int
    due_7_count: int
    due_30_count: int
    overdue_count: int
    insufficient_history: bool
    latest_tx_date: DateValue | None


class DetectCommitmentsOut(BaseModel):
    added_count: int
    updated_count: int
    insufficient_history: bool
