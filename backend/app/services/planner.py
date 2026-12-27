from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass
from app.services.commitments_detector import monthly_equivalent_paise
from app.services.narration_parser import make_payee_key

HIGH_INTEREST_THRESHOLD_BPS = 1000  # 10.00% p.a.
DISCLAIMER = "Estimates, not investment advice."


@dataclass(frozen=True)
class DebtInput:
    name: str
    balance_paise: int
    annual_rate_bps: int
    emi_paise: int


@dataclass(frozen=True)
class CommitmentInput:
    payee_key: str
    name: str
    type: str
    amount_paise: int
    frequency: str


@dataclass(frozen=True)
class SpendingTxInput:
    month_key: str
    direction: str
    amount_paise: int
    category_name: str
    counts_as_spending: bool
    payee_key: str


@dataclass(frozen=True)
class AllocationResult:
    step: int
    kind: str
    title: str
    suggested_paise: int
    explanation: str
    status: str


@dataclass(frozen=True)
class PlanResult:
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
    allocations: list[AllocationResult]
    disclaimer: str = DISCLAIMER


def suggest_monthly_salary(txs: list[SpendingTxInput]) -> int | None:
    by_month: dict[str, int] = defaultdict(int)
    for tx in txs:
        if tx.direction == "credit" and tx.category_name == "Salary":
            by_month[tx.month_key] += tx.amount_paise
    if not by_month:
        return None
    recent_months = sorted(by_month.keys(), reverse=True)[:3]
    total = sum(by_month[m] for m in recent_months)
    return int(round(total / len(recent_months)))


def build_monthly_plan(
    salary_override_paise: int | None,
    dependents: int,
    has_health_insurance: bool,
    has_term_insurance: bool,
    current_savings_paise: int,
    emergency_months: int,
    debts: list[DebtInput],
    confirmed_commitments: list[CommitmentInput],
    txs: list[SpendingTxInput],
) -> PlanResult:
    suggested_salary = suggest_monthly_salary(txs)
    salary_paise = salary_override_paise if salary_override_paise is not None else (suggested_salary or 0)

    debt_keys = {make_payee_key(d.name) for d in debts if d.name}
    non_duplicate_commitments: list[CommitmentInput] = []
    excluded_payee_keys: set[str] = set()

    for c in confirmed_commitments:
        excluded_payee_keys.add(c.payee_key)
        if c.type == "EMI" and (
            c.payee_key in debt_keys
            or make_payee_key(c.name) in debt_keys
            or any(dk and (dk in c.payee_key or c.payee_key in dk) for dk in debt_keys)
        ):
            continue
        non_duplicate_commitments.append(c)

    commitments_paise = sum(
        monthly_equivalent_paise(c.amount_paise, c.frequency)
        for c in non_duplicate_commitments
        if c.type != "SIP"
    )
    debt_emis_paise = sum(d.emi_paise for d in debts)

    other_by_month: dict[str, int] = defaultdict(int)
    for tx in txs:
        if tx.direction != "debit" or not tx.counts_as_spending:
            continue
        if tx.payee_key in excluded_payee_keys:
            continue
        if any(dk and (dk in tx.payee_key or tx.payee_key in dk) for dk in debt_keys):
            continue
        other_by_month[tx.month_key] += tx.amount_paise

    if other_by_month:
        recent_months = sorted(other_by_month.keys(), reverse=True)[:3]
        avg_other_spending = int(round(sum(other_by_month[m] for m in recent_months) / len(recent_months)))
    else:
        avg_other_spending = 0

    total_fixed_and_living = commitments_paise + debt_emis_paise + avg_other_spending
    leftover = salary_paise - total_fixed_and_living
    shortfall = max(0, -leftover)

    emergency_target = emergency_months * total_fixed_and_living
    emergency_gap = max(0, emergency_target - current_savings_paise)

    allocations: list[AllocationResult] = []
    remaining = max(0, leftover)

    if leftover <= 0:
        if not has_health_insurance or (dependents > 0 and not has_term_insurance):
            missing = []
            if not has_health_insurance:
                missing.append("health")
            if dependents > 0 and not has_term_insurance:
                missing.append("term")
            allocations.append(
                AllocationResult(
                    step=2,
                    kind="insurance",
                    title=f"Consider {' & '.join(missing)} insurance",
                    suggested_paise=0,
                    explanation="Fix the monthly shortfall first, then prioritize missing protection.",
                    status="reminder",
                )
            )
        return PlanResult(
            salary_paise=salary_paise,
            suggested_salary_paise=suggested_salary,
            confirmed_commitments_paise=commitments_paise,
            debt_emis_paise=debt_emis_paise,
            avg_other_spending_paise=avg_other_spending,
            leftover_paise=leftover,
            shortfall_paise=shortfall,
            emergency_months=emergency_months,
            emergency_target_paise=emergency_target,
            emergency_gap_paise=emergency_gap,
            allocations=allocations,
        )

    high_interest_debts = sorted(
        [d for d in debts if d.annual_rate_bps >= HIGH_INTEREST_THRESHOLD_BPS],
        key=lambda d: -d.annual_rate_bps,
    )
    if high_interest_debts:
        top_debt = high_interest_debts[0]
        extra_debt = min(remaining, top_debt.balance_paise)
        remaining -= extra_debt
        rate_pct = top_debt.annual_rate_bps / 100
        allocations.append(
            AllocationResult(
                step=1,
                kind="debt",
                title=f"Extra payment: {top_debt.name}",
                suggested_paise=extra_debt,
                explanation=f"Clears {rate_pct:.1f}% p.a. debt faster before investing surplus.",
                status="action",
            )
        )
    else:
        allocations.append(
            AllocationResult(
                step=1,
                kind="debt",
                title="High-interest debt",
                suggested_paise=0,
                explanation="No high-interest debts (≥10% p.a.) listed.",
                status="done",
            )
        )

    missing_insurance: list[str] = []
    if not has_health_insurance:
        missing_insurance.append("health")
    if dependents > 0 and not has_term_insurance:
        missing_insurance.append("term")
    if missing_insurance:
        allocations.append(
            AllocationResult(
                step=2,
                kind="insurance",
                title=f"Get {' & '.join(missing_insurance)} insurance",
                suggested_paise=0,
                explanation=f"Missing {' and '.join(missing_insurance)} cover increases financial risk for you{' and dependents' if dependents > 0 else ''}.",
                status="reminder",
            )
        )
    else:
        allocations.append(
            AllocationResult(
                step=2,
                kind="insurance",
                title="Insurance cover",
                suggested_paise=0,
                explanation="Essential health and term cover are marked active.",
                status="done",
            )
        )

    if emergency_gap > 0 and remaining > 0:
        ef_contrib = min(remaining, emergency_gap)
        remaining -= ef_contrib
        allocations.append(
            AllocationResult(
                step=3,
                kind="emergency",
                title=f"Emergency fund ({emergency_months} mo)",
                suggested_paise=ef_contrib,
                explanation=f"Builds toward {emergency_months} months of essential expenses.",
                status="action",
            )
        )
    elif emergency_gap == 0:
        allocations.append(
            AllocationResult(
                step=3,
                kind="emergency",
                title=f"Emergency fund ({emergency_months} mo)",
                suggested_paise=0,
                explanation="Your current savings already meet this target.",
                status="done",
            )
        )
    else:
        allocations.append(
            AllocationResult(
                step=3,
                kind="emergency",
                title=f"Emergency fund ({emergency_months} mo)",
                suggested_paise=0,
                explanation="No surplus left after higher-priority debt repayment.",
                status="skipped",
            )
        )

    allocations.append(
        AllocationResult(
            step=4,
            kind="goals",
            title="Goals allocation",
            suggested_paise=remaining,
            explanation=(
                "Surplus available to allocate across your goals by priority."
                if remaining > 0
                else "No surplus left after debt and emergency fund priorities."
            ),
            status="action" if remaining > 0 else "skipped",
        )
    )

    return PlanResult(
        salary_paise=salary_paise,
        suggested_salary_paise=suggested_salary,
        confirmed_commitments_paise=commitments_paise,
        debt_emis_paise=debt_emis_paise,
        avg_other_spending_paise=avg_other_spending,
        leftover_paise=leftover,
        shortfall_paise=shortfall,
        emergency_months=emergency_months,
        emergency_target_paise=emergency_target,
        emergency_gap_paise=emergency_gap,
        allocations=allocations,
    )
