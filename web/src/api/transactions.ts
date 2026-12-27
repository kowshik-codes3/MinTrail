import { getFirebaseAuth } from '../lib/firebase';
import type { NewTransactionInput, TransactionDirection, TransactionRecord, TransactionSource } from '../types/transaction';

const API_URL = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/+$/, '') || 'http://localhost:8000';

type ApiTransaction = {
  id: number;
  date: string;
  amount_paise: number;
  direction: TransactionDirection;
  description: string;
  category: string;
  reference_no: string | null;
  source: TransactionSource;
  upi_type?: string | null;
  payee_name?: string | null;
  payee_key?: string | null;
  note_hint?: string | null;
  is_mandate?: boolean;
  category_source?: string;
  match_type?: 'exact' | 'partial' | 'fuzzy' | null;
};

export type SearchChip = {
  key: string;
  label: string;
  value: string;
};

export type ParsedFilters = {
  text: string;
  date_from: string | null;
  date_to: string | null;
  amount_min_paise: number | null;
  amount_max_paise: number | null;
  direction: TransactionDirection | null;
  category: string | null;
  payee: string | null;
  recurring: boolean | null;
};

export type TransactionSort = 'relevance' | 'date_desc' | 'date_asc' | 'amount_desc' | 'amount_asc';

export type TransactionSearchParams = {
  q?: string;
  date_from?: string;
  date_to?: string;
  amount_min_paise?: number;
  amount_max_paise?: number;
  category?: string;
  direction?: TransactionDirection;
  payee?: string;
  recurring?: boolean;
  sort?: TransactionSort;
  page?: number;
  page_size?: number;
};

export type TransactionSearchResult = {
  items: (TransactionRecord & { matchType?: 'exact' | 'partial' | 'fuzzy' | null })[];
  totalCount: number;
  totalSpentPaise: number;
  totalReceivedPaise: number;
  page: number;
  pageSize: number;
  totalPages: number;
  parsedFilters: ParsedFilters;
  chips: SearchChip[];
};

export type SearchSuggestions = {
  payees: string[];
  categories: string[];
};

function mapTransaction(row: ApiTransaction): TransactionRecord & { matchType?: 'exact' | 'partial' | 'fuzzy' | null } {
  return {
    id: String(row.id),
    date: row.date,
    amountPaise: row.amount_paise,
    direction: row.direction,
    description: row.description,
    category: row.category,
    referenceNo: row.reference_no ?? undefined,
    source: row.source,
    upiType: row.upi_type ?? null,
    payeeName: row.payee_name ?? null,
    payeeKey: row.payee_key ?? null,
    noteHint: row.note_hint ?? null,
    isMandate: Boolean(row.is_mandate),
    categorySource: row.category_source ?? 'default',
    matchType: row.match_type ?? null,
  };
}

async function authHeaders(): Promise<Record<string, string>> {
  const user = getFirebaseAuth()?.currentUser;
  if (!user) {
    throw new Error('You must be signed in to access transactions.');
  }
  const token = await user.getIdToken();
  return {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  };
}

async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = await authHeaders();
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      ...init,
      headers: { ...headers, ...(init?.headers ?? {}) },
    });
  } catch {
    throw new Error('Cannot reach the Mintrail server. Make sure the backend is running on ' + API_URL + '.');
  }

  if (!response.ok) {
    if (response.status === 401) {
      throw new Error('Your session expired. Please sign out and sign in again.');
    }
    throw new Error(`Request failed (${response.status}). Please try again.`);
  }

  return response.json() as Promise<T>;
}

export async function listTransactions(): Promise<TransactionRecord[]> {
  const rows = await apiRequest<ApiTransaction[]>('/transactions');
  return rows.map(mapTransaction);
}

export async function addTransaction(input: NewTransactionInput): Promise<TransactionRecord> {
  const created = await apiRequest<ApiTransaction>('/transactions', {
    method: 'POST',
    body: JSON.stringify({
      date: input.date,
      amount_paise: input.amountPaise,
      direction: input.direction,
      description: input.description,
      category: input.category,
      reference_no: input.referenceNo ?? null,
    }),
  });
  return mapTransaction(created);
}

export async function updateTransactionCategory(id: string, category: string): Promise<TransactionRecord> {
  const updated = await apiRequest<ApiTransaction>(`/transactions/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify({ category }),
  });
  return mapTransaction(updated);
}

type ApiSearchResponse = {
  items: ApiTransaction[];
  total_count: number;
  total_spent_paise: number;
  total_received_paise: number;
  page: number;
  page_size: number;
  total_pages: number;
  parsed_filters: ParsedFilters;
  chips: SearchChip[];
};

export async function searchTransactions(params: TransactionSearchParams): Promise<TransactionSearchResult> {
  const qs = new URLSearchParams();
  if (params.q?.trim()) qs.set('q', params.q.trim());
  if (params.date_from) qs.set('date_from', params.date_from);
  if (params.date_to) qs.set('date_to', params.date_to);
  if (params.amount_min_paise !== undefined) qs.set('amount_min_paise', String(params.amount_min_paise));
  if (params.amount_max_paise !== undefined) qs.set('amount_max_paise', String(params.amount_max_paise));
  if (params.category) qs.set('category', params.category);
  if (params.direction) qs.set('direction', params.direction);
  if (params.payee) qs.set('payee', params.payee);
  if (params.recurring !== undefined) qs.set('recurring', String(params.recurring));
  if (params.sort) qs.set('sort', params.sort);
  if (params.page) qs.set('page', String(params.page));
  if (params.page_size) qs.set('page_size', String(params.page_size));

  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  const res = await apiRequest<ApiSearchResponse>(`/transactions/search${suffix}`);
  return {
    items: res.items.map(mapTransaction),
    totalCount: res.total_count,
    totalSpentPaise: res.total_spent_paise,
    totalReceivedPaise: res.total_received_paise,
    page: res.page,
    pageSize: res.page_size,
    totalPages: res.total_pages,
    parsedFilters: res.parsed_filters,
    chips: res.chips,
  };
}

export async function fetchSearchSuggestions(q: string): Promise<SearchSuggestions> {
  const qs = q.trim() ? `?q=${encodeURIComponent(q.trim())}` : '';
  return apiRequest<SearchSuggestions>(`/transactions/suggestions${qs}`);
}
