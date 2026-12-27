from datetime import date as DateValue
from typing import Literal
from pydantic import BaseModel


class ColumnMappingSchema(BaseModel):
    date: str | None = None
    description: str | None = None
    debit: str | None = None
    credit: str | None = None
    amount: str | None = None
    balance: str | None = None
    reference: str | None = None


class PreviewRowOut(BaseModel):
    row_number: int
    date: DateValue
    description: str
    amount_paise: int
    direction: Literal["debit", "credit"]
    balance_paise: int | None
    reference_no: str | None
    category: str
    balance_mismatch: bool
    is_duplicate: bool
    status: Literal["new", "duplicate", "flagged"]


class ImportPreviewOut(BaseModel):
    headers: list[str]
    guessed_mapping: ColumnMappingSchema
    active_mapping: ColumnMappingSchema
    rows: list[PreviewRowOut]
    total_count: int
    new_count: int
    duplicate_count: int
    flagged_count: int
    uncategorised_count: int


class ImportConfirmOut(BaseModel):
    imported: int
    skipped: int
    uncategorised: int
    flagged: int
