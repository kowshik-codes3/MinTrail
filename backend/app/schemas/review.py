from typing import Literal
from pydantic import BaseModel, Field


class ReviewGroupKey(BaseModel):
    payee_key: str = Field(min_length=1, max_length=120)
    direction: Literal["debit", "credit"]


class ReviewGroupOut(BaseModel):
    payee_key: str
    payee_name: str
    direction: Literal["debit", "credit"]
    count: int
    total_paise: int
    upi_type: str | None
    is_mandate: bool


class ReviewApplyIn(BaseModel):
    groups: list[ReviewGroupKey] = Field(min_length=1)
    category: str = Field(min_length=1, max_length=80)


class UndoTxSnapshot(BaseModel):
    id: int
    previous_category_id: int | None
    previous_category_source: str


class UndoLabelSnapshot(BaseModel):
    pattern: str
    direction: str | None
    previous_category_id: int | None


class ReviewApplyOut(BaseModel):
    updated_count: int
    category: str
    tx_snapshots: list[UndoTxSnapshot]
    label_snapshots: list[UndoLabelSnapshot]


class ReviewUndoIn(BaseModel):
    tx_snapshots: list[UndoTxSnapshot]
    label_snapshots: list[UndoLabelSnapshot]


class ReviewUndoOut(BaseModel):
    restored_count: int


class RecategoriseOut(BaseModel):
    total_count: int
    before_categorised: int
    after_categorised: int
    updated_count: int
    distinct_uncategorised_payees: int
