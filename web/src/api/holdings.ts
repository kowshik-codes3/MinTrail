import { getFirebaseAuth } from '../lib/firebase';

const API_URL = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/+$/, '') || 'http://localhost:8000';

export type HoldingType = 'MF' | 'Stock' | 'FD' | 'PF' | 'Gold' | 'Other';

export type HoldingItem = {
  id: number;
  goal_id: number | null;
  name: string;
  holding_type: HoldingType;
  value_paise: number;
  source: 'cas' | 'manual';
  as_of_date: string;
};

async function authToken(): Promise<string> {
  const user = getFirebaseAuth()?.currentUser;
  if (!user) throw new Error('You must be signed in.');
  return user.getIdToken();
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const token = await authToken();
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

export function fetchHoldings(): Promise<HoldingItem[]> {
  return request<HoldingItem[]>('/holdings');
}

export function createHolding(payload: {
  name: string;
  holding_type: HoldingType;
  value_paise: number;
  goal_id?: number | null;
}): Promise<HoldingItem> {
  return request<HoldingItem>('/holdings', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function linkHoldingToGoal(id: number, goalId: number | null): Promise<HoldingItem> {
  return request<HoldingItem>(`/holdings/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(goalId === null ? { unlink_goal: true } : { goal_id: goalId }),
  });
}

export function deleteHolding(id: number): Promise<void> {
  return request<void>(`/holdings/${id}`, { method: 'DELETE' });
}

export async function importCasPdf(file: File, password: string): Promise<{ imported: number; total_value_paise: number }> {
  const token = await authToken();
  const form = new FormData();
  form.append('file', file);
  form.append('password', password);
  let response: Response;
  try {
    response = await fetch(`${API_URL}/holdings/cas-import`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: form,
    });
  } catch {
    throw new Error(`Cannot reach the Mintrail server at ${API_URL}.`);
  }
  if (!response.ok) {
    let detail = `CAS import failed (${response.status}).`;
    try {
      const body = (await response.json()) as { detail?: string };
      if (body.detail) detail = body.detail;
    } catch {
      // keep default
    }
    throw new Error(detail);
  }
  return response.json() as Promise<{ imported: number; total_value_paise: number }>;
}
