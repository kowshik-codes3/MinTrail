from pydantic import BaseModel, ConfigDict, Field


class BudgetUpsert(BaseModel):
    category: str = Field(min_length=1, max_length=80)
    limit_paise: int = Field(gt=0)


class BudgetUpdate(BaseModel):
    limit_paise: int = Field(gt=0)


class BudgetOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    category_id: int
    category: str
    limit_paise: int
