from __future__ import annotations

import calendar
import json
import math
from dataclasses import dataclass
from datetime import date
from functools import lru_cache
from pathlib import Path

CONFIG_PATH = Path(__file__).resolve().parents[1] / "data" / "allocation_config.json"
MAX_PROJECTION_MONTHS = 600  # 50 years cap


@lru_cache(maxsize=1)
def load_allocation_config() -> dict:
    return json.loads(CONFIG_PATH.read_text(encoding="utf-8"))


def _add_months(d: date, months: int) -> date:
    total = d.year * 12 + (d.month - 1) + months
    y = total // 12
    m = (total % 12) + 1
    day = min(d.day, calendar.monthrange(y, m)[1])
    return date(y, m, day)


def _horizon_bucket(years_left: float) -> str:
    if years_left < 3.0:
        return "short"
    if years_left <= 5.0:
        return "medium"
    return "long"


@dataclass(frozen=True)
class GoalProjection:
    inflation_adjusted_target_paise: int
    months_left: int
    is_past_target_date: bool
    progress_percent: int
    allocation: dict[str, int]  # {"equity": %, "debt": %, "gold": %}
    monthly_needed_paise: int
    low_date: date | None
    expected_date: date | None
    high_date: date | None
    explanation: str


def _months_to_target(
    saved_paise: int,
    target_paise: int,
    monthly_contrib_paise: int,
    annual_return_pct: float,
    today: date,
) -> date | None:
    if saved_paise >= target_paise:
        return today
    if monthly_contrib_paise <= 0 and annual_return_pct <= 0:
        return None

    r = (annual_return_pct / 100.0) / 12.0
    balance = float(saved_paise)
    contrib = float(monthly_contrib_paise)
    goal = float(target_paise)

    for m in range(1, MAX_PROJECTION_MONTHS + 1):
        balance = balance * (1.0 + r) + contrib
        if balance >= goal:
            return _add_months(today, m)
    return None


def _monthly_needed(
    saved_paise: int,
    target_paise: int,
    months_left: int,
    annual_return_pct: float,
) -> int:
    if saved_paise >= target_paise:
        return 0
    if months_left <= 0:
        return target_paise - saved_paise

    r = (annual_return_pct / 100.0) / 12.0
    if r == 0:
        return int(math.ceil((target_paise - saved_paise) / months_left))

    growth = (1.0 + r) ** months_left
    fv_saved = saved_paise * growth
    remaining = target_paise - fv_saved
    if remaining <= 0:
        return 0
    annuity_factor = (growth - 1.0) / r
    return int(math.ceil(remaining / annuity_factor))


def compute_goal_projection(
    target_paise: int,
    saved_paise: int,
    target_date: date,
    inflation_bps: int,
    risk_level: str,
    monthly_available_paise: int = 0,
    today: date | None = None,
    override_returns: dict[str, dict[str, float]] | None = None,
) -> GoalProjection:
    ref = today or date.today()
    config = load_allocation_config()
    days_left = (target_date - ref).days
    is_past = days_left < 0
    months_left = max(0, (target_date.year - ref.year) * 12 + (target_date.month - ref.month))
    years_left = max(0.0, days_left / 365.25)

    inflation_rate = inflation_bps / 10000.0
    adjusted_target = int(round(target_paise * ((1.0 + inflation_rate) ** years_left)))
    if adjusted_target <= 0:
        adjusted_target = target_paise

    bucket = _horizon_bucket(years_left)
    risk_key = risk_level if risk_level in ("low", "medium", "high") else "medium"
    alloc = dict(config["allocations"][bucket][risk_key])

    returns_cfg = override_returns if override_returns is not None else config["annual_returns_pct"]

    def blended_return(scenario: str) -> float:
        return (
            alloc["equity"] * returns_cfg["equity"][scenario]
            + alloc["debt"] * returns_cfg["debt"][scenario]
            + alloc["gold"] * returns_cfg["gold"][scenario]
        ) / 100.0

    r_low = blended_return("low")
    r_exp = blended_return("expected")
    r_high = blended_return("high")

    needed = _monthly_needed(saved_paise, adjusted_target, months_left, r_exp)
    contrib = monthly_available_paise if monthly_available_paise > 0 else needed

    low_date = _months_to_target(saved_paise, adjusted_target, contrib, r_low, ref)
    exp_date = _months_to_target(saved_paise, adjusted_target, contrib, r_exp, ref)
    high_date = _months_to_target(saved_paise, adjusted_target, contrib, r_high, ref)

    pct = min(100, int(round(saved_paise * 100 / adjusted_target))) if adjusted_target > 0 else 0

    if is_past and saved_paise < adjusted_target:
        explanation = "Target date has passed — update the date or fund the remaining gap."
    elif bucket == "short":
        explanation = "Under 3 years: 0% equity to protect near-term capital."
    elif bucket == "medium":
        explanation = f"3–5 years ({risk_key} risk): balanced mix across equity, debt and gold."
    else:
        explanation = f"Over 5 years ({risk_key} risk): higher equity share for long-term growth."

    return GoalProjection(
        inflation_adjusted_target_paise=adjusted_target,
        months_left=months_left,
        is_past_target_date=is_past,
        progress_percent=pct,
        allocation=alloc,
        monthly_needed_paise=needed,
        low_date=low_date,
        expected_date=exp_date,
        high_date=high_date,
        explanation=explanation,
    )
