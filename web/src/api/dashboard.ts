import type { CommitmentItem } from './commitments';
import { getFirebaseAuth } from '../lib/firebase';
import type { TransactionDirection, TransactionSource } from '../types/transaction';

const API_URL = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/+$/, '') || 'http://localhost:8000';

export type CategorySpend = {
  category: string;
  amount_paise: number;
  percent: number;
};

export type TrendPoint = {
  month: string;
  label: string;
  income_paise: number;
  spending_paise: number;
  net_saved_paise: number;
};

export type TopPayee = {
  payee_name: string;
  payee_key: string;
  count: number;
  amount_paise: number;
};

export type BudgetProgress = {
  id: number;
  category: string;
  limit_paise: number;
  spent_paise: number;
  percent: number;
  status: 'normal' | 'near' | 'over';
};

export type DashboardTransaction = {
  id: number;
  date: string;
  amount_paise: number;
  direction: TransactionDirection;
  description: string;
  category: string;
  source: TransactionSource;
  payee_name?: string | null;
  is_mandate?: boolean;
};

export type DashboardResponse = {
  selected_month: string;
  available_months: string[];
  income_paise: number;
  spending_paise: number;
  net_saved_paise: number;
  prev_income_paise: number;
  prev_spending_paise: number;
  prev_net_saved_paise: number;
  income_change_pct: number | null;
  spending_change_pct: number | null;
  net_saved_change_pct: number | null;
  by_category: CategorySpend[];
  trend: TrendPoint[];
  top_payees: TopPayee[];
  budgets: BudgetProgress[];
  recent_transactions: DashboardTransaction[];
  upcoming_commitments: CommitmentItem[];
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

export function fetchDashboard(month?: string): Promise<DashboardResponse> {
  const qs = month ? `?month=${encodeURIComponent(month)}` : '';
  return request<DashboardResponse>(`/dashboard${qs}`);
}

export function saveBudget(category: string, limitPaise: number): Promise<{ id: number; category: string; limit_paise: number }> {
  return request('/budgets', {
    method: 'POST',
    body: JSON.stringify({ category, limit_paise: limitPaise }),
  });
}

export function deleteBudget(id: number): Promise<void> {
  return request<void>(`/budgets/${id}`, { method: 'DELETE' });
}
