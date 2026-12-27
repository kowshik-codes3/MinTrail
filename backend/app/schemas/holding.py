from datetime import date as DateValue
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field

HoldingType = Literal["MF", "Stock", "FD", "PF", "Gold", "Other"]


class HoldingCreate(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    holding_type: HoldingType = "FD"
    value_paise: int = Field(gt=0)
    goal_id: int | None = None
    as_of_date: DateValue | None = None


class HoldingUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    holding_type: HoldingType | None = None
    value_paise: int | None = Field(default=None, gt=0)
    goal_id: int | None = None
    unlink_goal: bool = False


class HoldingOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    goal_id: int | None
    name: str
    holding_type: HoldingType
    value_paise: int
    source: Literal["cas", "manual"]
    as_of_date: DateValue


class CasImportOut(BaseModel):
    imported: int
    total_value_paise: int
