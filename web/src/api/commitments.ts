import { getFirebaseAuth } from '../lib/firebase';

const API_URL = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/+$/, '') || 'http://localhost:8000';

export type CommitmentType = 'Subscription' | 'EMI' | 'Rent' | 'Insurance' | 'SIP' | 'Other';
export type CommitmentFrequency = 'weekly' | 'monthly' | 'quarterly' | 'yearly';
export type CommitmentStatus = 'suggested' | 'confirmed' | 'dismissed' | 'ended';
export type DueState = 'paid' | 'due_7' | 'due_30' | 'overdue' | 'no_recent_data' | 'upcoming';

export type CommitmentItem = {
  id: number;
  payee_key: string;
  name: string;
  type: CommitmentType;
  amount_paise: number;
  frequency: CommitmentFrequency;
  next_due_date: string;
  status: CommitmentStatus;
  confidence: string;
  last_paid_date: string | null;
  due_state: DueState;
  monthly_equivalent_paise: number;
  yearly_equivalent_paise: number;
};

export type CommitmentsListResponse = {
  items: CommitmentItem[];
  monthly_spending_paise: number;
  yearly_spending_paise: number;
  monthly_sip_paise: number;
  yearly_sip_paise: number;
  due_7_count: number;
  due_30_count: number;
  overdue_count: number;
  insufficient_history: boolean;
  latest_tx_date: string | null;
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

export function fetchCommitments(): Promise<CommitmentsListResponse> {
  return request<CommitmentsListResponse>('/commitments');
}

export function detectCommitments(): Promise<{ added_count: number; updated_count: number; insufficient_history: boolean }> {
  return request('/commitments/detect', { method: 'POST' });
}

export function createCommitment(payload: {
  name: string;
  type: CommitmentType;
  amount_paise: number;
  frequency: CommitmentFrequency;
  next_due_date: string;
}): Promise<CommitmentItem> {
  return request<CommitmentItem>('/commitments', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateCommitment(
  id: number,
  payload: Partial<{
    name: string;
    type: CommitmentType;
    amount_paise: number;
    frequency: CommitmentFrequency;
    next_due_date: string;
    status: CommitmentStatus;
  }>,
): Promise<CommitmentItem> {
  return request<CommitmentItem>(`/commitments/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function deleteCommitment(id: number): Promise<void> {
  return request<void>(`/commitments/${id}`, { method: 'DELETE' });
}
