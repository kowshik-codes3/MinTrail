import { getFirebaseAuth } from '../lib/firebase';
import type { TransactionDirection } from '../types/transaction';

const API_URL = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/+$/, '') || 'http://localhost:8000';

export type CategoryItem = {
  id: number;
  name: string;
  counts_as_spending: boolean;
};

export type ReviewGroup = {
  payee_key: string;
  payee_name: string;
  direction: TransactionDirection;
  count: number;
  total_paise: number;
  upi_type: string | null;
  is_mandate: boolean;
};

export type UndoTxSnapshot = {
  id: number;
  previous_category_id: number | null;
  previous_category_source: string;
};

export type UndoLabelSnapshot = {
  pattern: string;
  direction: string | null;
  previous_category_id: number | null;
};

export type ReviewApplyResponse = {
  updated_count: number;
  category: string;
  tx_snapshots: UndoTxSnapshot[];
  label_snapshots: UndoLabelSnapshot[];
};

export type RecategoriseResponse = {
  total_count: number;
  before_categorised: number;
  after_categorised: number;
  updated_count: number;
  distinct_uncategorised_payees: number;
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
  return response.json() as Promise<T>;
}

export function fetchCategories(): Promise<CategoryItem[]> {
  return request<CategoryItem[]>('/categories');
}

export function createCategory(name: string, countsAsSpending: boolean): Promise<CategoryItem> {
  return request<CategoryItem>('/categories', {
    method: 'POST',
    body: JSON.stringify({ name, counts_as_spending: countsAsSpending }),
  });
}

export function fetchReviewGroups(): Promise<ReviewGroup[]> {
  return request<ReviewGroup[]>('/review/groups');
}

export function applyReviewCategory(
  groups: { payee_key: string; direction: TransactionDirection }[],
  category: string,
): Promise<ReviewApplyResponse> {
  return request<ReviewApplyResponse>('/review/apply', {
    method: 'POST',
    body: JSON.stringify({ groups, category }),
  });
}

export function undoReviewCategory(
  txSnapshots: UndoTxSnapshot[],
  labelSnapshots: UndoLabelSnapshot[],
): Promise<{ restored_count: number }> {
  return request<{ restored_count: number }>('/review/undo', {
    method: 'POST',
    body: JSON.stringify({ tx_snapshots: txSnapshots, label_snapshots: labelSnapshots }),
  });
}

export function recategoriseAll(): Promise<RecategoriseResponse> {
  return request<RecategoriseResponse>('/review/recategorise', {
    method: 'POST',
  });
}
