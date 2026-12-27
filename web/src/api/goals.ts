import { getFirebaseAuth } from '../lib/firebase';

const API_URL = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/+$/, '') || 'http://localhost:8000';

export type GoalItem = {
  id: number;
  name: string;
  target_paise: number;
  target_date: string;
  priority: number;
  saved_paise: number;
  linked_holdings_paise: number;
  total_saved_paise: number;
  inflation_bps: number;
  inflation_adjusted_target_paise: number;
  months_left: number;
  is_past_target_date: boolean;
  progress_percent: number;
  allocation: { equity: number; debt: number; gold: number };
  monthly_needed_paise: number;
  low_date: string | null;
  expected_date: string | null;
  high_date: string | null;
  explanation: string;
  disclaimer: string;
};

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const user = getFirebaseAuth()?.currentUser;
  if (!user) throw new Error('You must be signed in.');
  const token = await user.getIdToken();
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
    });
  } catch {
    throw new Error(`Cannot reach the Mintrail server at ${API_URL}.`);
  }
  if (!response.ok) {
    let detail = `Request failed (${response.status}).`;
    try {
      const body = (await response.json()) as { detail?: string };
      if (body.detail) detail = body.detail;
    } catch {
      // keep default
    }
    throw new Error(detail);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export function fetchGoals(): Promise<GoalItem[]> {
  return request<GoalItem[]>('/goals');
}

export function createGoal(payload: {
  name: string;
  target_paise: number;
  target_date: string;
  priority: number;
  saved_paise: number;
  inflation_bps: number;
}): Promise<GoalItem> {
  return request<GoalItem>('/goals', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateGoal(
  id: number,
  payload: Partial<{
    name: string;
    target_paise: number;
    target_date: string;
    priority: number;
    saved_paise: number;
    inflation_bps: number;
  }>,
): Promise<GoalItem> {
  return request<GoalItem>(`/goals/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function deleteGoal(id: number): Promise<void> {
  return request<void>(`/goals/${id}`, { method: 'DELETE' });
}
