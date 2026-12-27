from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.core.auth import get_current_user
from app.core.database import get_db
from app.models.goal import Goal
from app.models.holding import Holding
from app.models.profile import UserProfile
from app.models.user import User
from app.schemas.goal import AllocationSplit, GoalCreate, GoalOut, GoalUpdate
from app.services.projections import compute_goal_projection

router = APIRouter(prefix="/goals", tags=["goals"])


def _get_risk(db: Session, user_id: int) -> str:
    prof = db.execute(select(UserProfile).where(UserProfile.user_id == user_id)).scalar_one_or_none()
    return prof.risk_level if prof is not None else "medium"


def _to_out(goal: Goal, risk_level: str, linked_holdings_paise: int = 0) -> GoalOut:
    total_saved = goal.saved_paise + linked_holdings_paise
    proj = compute_goal_projection(
        target_paise=goal.target_paise,
        saved_paise=total_saved,
        target_date=goal.target_date,
        inflation_bps=goal.inflation_bps,
        risk_level=risk_level,
    )
    return GoalOut(
        id=goal.id,
        name=goal.name,
        target_paise=goal.target_paise,
        target_date=goal.target_date,
        priority=goal.priority,
        saved_paise=goal.saved_paise,
        linked_holdings_paise=linked_holdings_paise,
        total_saved_paise=total_saved,
        inflation_bps=goal.inflation_bps,
        inflation_adjusted_target_paise=proj.inflation_adjusted_target_paise,
        months_left=proj.months_left,
        is_past_target_date=proj.is_past_target_date,
        progress_percent=proj.progress_percent,
        allocation=AllocationSplit(**proj.allocation),
        monthly_needed_paise=proj.monthly_needed_paise,
        low_date=proj.low_date,
        expected_date=proj.expected_date,
        high_date=proj.high_date,
        explanation=proj.explanation,
    )


@router.get("", response_model=list[GoalOut])
def list_goals(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[GoalOut]:
    risk = _get_risk(db, current_user.id)
    goals = (
        db.execute(
            select(Goal)
            .where(Goal.user_id == current_user.id)
            .order_by(Goal.priority.asc(), Goal.target_date.asc(), Goal.id.asc())
        )
        .scalars()
        .all()
    )
    linked_map: dict[int, int] = {}
    for h in db.execute(
        select(Holding).where(Holding.user_id == current_user.id, Holding.goal_id.is_not(None))
    ).scalars().all():
        if h.goal_id is not None:
            linked_map[h.goal_id] = linked_map.get(h.goal_id, 0) + h.value_paise
    return [_to_out(g, risk, linked_holdings_paise=linked_map.get(g.id, 0)) for g in goals]


@router.post("", response_model=GoalOut, status_code=status.HTTP_201_CREATED)
def create_goal(
    payload: GoalCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> GoalOut:
    goal = Goal(
        user_id=current_user.id,
        name=payload.name.strip(),
        target_paise=payload.target_paise,
        target_date=payload.target_date,
        priority=payload.priority,
        saved_paise=payload.saved_paise,
        inflation_bps=payload.inflation_bps,
    )
    db.add(goal)
    db.commit()
    db.refresh(goal)
    return _to_out(goal, _get_risk(db, current_user.id))


@router.patch("/{goal_id}", response_model=GoalOut)
def update_goal(
    goal_id: int,
    payload: GoalUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> GoalOut:
    goal = db.execute(select(Goal).where(Goal.id == goal_id, Goal.user_id == current_user.id)).scalar_one_or_none()
    if goal is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Goal not found.")
    if payload.name is not None:
        goal.name = payload.name.strip()
    if payload.target_paise is not None:
        goal.target_paise = payload.target_paise
    if payload.target_date is not None:
        goal.target_date = payload.target_date
    if payload.priority is not None:
        goal.priority = payload.priority
    if payload.saved_paise is not None:
        goal.saved_paise = payload.saved_paise
    if payload.inflation_bps is not None:
        goal.inflation_bps = payload.inflation_bps
    db.commit()
    db.refresh(goal)
    return _to_out(goal, _get_risk(db, current_user.id))


@router.delete("/{goal_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_goal(
    goal_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> None:
    goal = db.execute(select(Goal).where(Goal.id == goal_id, Goal.user_id == current_user.id)).scalar_one_or_none()
    if goal is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Goal not found.")
    db.delete(goal)
    db.commit()
