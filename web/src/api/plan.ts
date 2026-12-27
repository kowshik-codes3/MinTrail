import { getFirebaseAuth } from '../lib/firebase';

const API_URL = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/+$/, '') || 'http://localhost:8000';

export type RiskLevel = 'low' | 'medium' | 'high';

export type UserProfile = {
  monthly_salary_paise: number | null;
  suggested_salary_paise: number | null;
  dependents: number;
  has_health_insurance: boolean;
  has_term_insurance: boolean;
  current_savings_paise: number;
  risk_level: RiskLevel;
  emergency_months: number;
};

export type DebtItem = {
  id: number;
  name: string;
  balance_paise: number;
  annual_rate_bps: number;
  emi_paise: number;
};

export type PlanAllocationItem = {
  step: number;
  kind: 'debt' | 'insurance' | 'emergency' | 'goals';
  title: string;
  suggested_paise: number;
  explanation: string;
  status: 'action' | 'reminder' | 'done' | 'skipped';
};

export type MonthlyPlan = {
  salary_paise: number;
  suggested_salary_paise: number | null;
  confirmed_commitments_paise: number;
  debt_emis_paise: number;
  avg_other_spending_paise: number;
  leftover_paise: number;
  shortfall_paise: number;
  emergency_months: number;
  emergency_target_paise: number;
  emergency_gap_paise: number;
  allocations: PlanAllocationItem[];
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

export function fetchProfile(): Promise<UserProfile> {
  return request<UserProfile>('/profile');
}

export function saveProfile(payload: Omit<UserProfile, 'suggested_salary_paise'>): Promise<UserProfile> {
  return request<UserProfile>('/profile', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export function fetchDebts(): Promise<DebtItem[]> {
  return request<DebtItem[]>('/debts');
}

export function createDebt(payload: Omit<DebtItem, 'id'>): Promise<DebtItem> {
  return request<DebtItem>('/debts', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function deleteDebt(id: number): Promise<void> {
  return request<void>(`/debts/${id}`, { method: 'DELETE' });
}

export function fetchMonthlyPlan(): Promise<MonthlyPlan> {
  return request<MonthlyPlan>('/plan');
}
