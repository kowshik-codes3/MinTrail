from datetime import date as DateValue, datetime
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, field_validator


class TransactionCreate(BaseModel):
    model_config = ConfigDict(extra="ignore")

    date: DateValue
    amount_paise: int = Field(gt=0)
    direction: Literal["debit", "credit"]
    description: str = Field(min_length=1, max_length=255)
    category: str | None = None
    category_id: int | None = None
    reference_no: str | None = Field(default=None, max_length=120)

    @field_validator("description")
    @classmethod
    def strip_description(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Description cannot be empty.")
        return cleaned


class TransactionUpdate(BaseModel):
    model_config = ConfigDict(extra="ignore")

    category: str = Field(min_length=1, max_length=80)


class TransactionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    date: DateValue
    amount_paise: int
    direction: Literal["debit", "credit"]
    description: str
    category_id: int | None
    category: str
    reference_no: str | None
    balance_paise: int | None
    source: Literal["manual", "statement", "gmail"]
    upi_type: str | None = None
    payee_name: str | None = None
    payee_key: str | None = None
    note_hint: str | None = None
    is_mandate: bool = False
    category_source: str = "default"
    created_at: datetime
    match_type: Literal["exact", "partial", "fuzzy"] | None = None


class SearchChipOut(BaseModel):
    key: str
    label: str
    value: str


class ParsedFiltersOut(BaseModel):
    text: str = ""
    date_from: DateValue | None = None
    date_to: DateValue | None = None
    amount_min_paise: int | None = None
    amount_max_paise: int | None = None
    direction: Literal["debit", "credit"] | None = None
    category: str | None = None
    payee: str | None = None
    recurring: bool | None = None


class TransactionSearchResponse(BaseModel):
    items: list[TransactionOut]
    total_count: int
    total_spent_paise: int
    total_received_paise: int
    page: int
    page_size: int
    total_pages: int
    parsed_filters: ParsedFiltersOut
    chips: list[SearchChipOut]


class SearchSuggestionOut(BaseModel):
    payees: list[str]
    categories: list[str]
