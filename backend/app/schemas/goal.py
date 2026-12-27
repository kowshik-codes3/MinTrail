from datetime import date as DateValue
from pydantic import BaseModel, ConfigDict, Field


class GoalCreate(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    target_paise: int = Field(gt=0)
    target_date: DateValue
    priority: int = Field(default=2, ge=1, le=3)
    saved_paise: int = Field(default=0, ge=0)
    inflation_bps: int = Field(default=600, ge=0, le=3000)


class GoalUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=160)
    target_paise: int | None = Field(default=None, gt=0)
    target_date: DateValue | None = None
    priority: int | None = Field(default=None, ge=1, le=3)
    saved_paise: int | None = Field(default=None, ge=0)
    inflation_bps: int | None = Field(default=None, ge=0, le=3000)


class AllocationSplit(BaseModel):
    equity: int
    debt: int
    gold: int


class GoalOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    target_paise: int
    target_date: DateValue
    priority: int
    saved_paise: int
    linked_holdings_paise: int = 0
    total_saved_paise: int
    inflation_bps: int
    inflation_adjusted_target_paise: int
    months_left: int
    is_past_target_date: bool
    progress_percent: int
    allocation: AllocationSplit
    monthly_needed_paise: int
    low_date: DateValue | None
    expected_date: DateValue | None
    high_date: DateValue | None
    explanation: str
    disclaimer: str = "Estimates, not investment advice."
