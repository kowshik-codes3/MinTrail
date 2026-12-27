import { getFirebaseAuth } from '../lib/firebase';
import type { TransactionDirection } from '../types/transaction';

const API_URL = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/+$/, '') || 'http://localhost:8000';

export type ColumnMapping = {
  date: string | null;
  description: string | null;
  debit: string | null;
  credit: string | null;
  amount: string | null;
  balance: string | null;
  reference: string | null;
};

export type PreviewRow = {
  row_number: number;
  date: string;
  description: string;
  amount_paise: number;
  direction: TransactionDirection;
  balance_paise: number | null;
  reference_no: string | null;
  category: string;
  balance_mismatch: boolean;
  is_duplicate: boolean;
  status: 'new' | 'duplicate' | 'flagged';
};

export type ImportPreviewResponse = {
  headers: string[];
  guessed_mapping: ColumnMapping;
  active_mapping: ColumnMapping;
  rows: PreviewRow[];
  total_count: number;
  new_count: number;
  duplicate_count: number;
  flagged_count: number;
  uncategorised_count: number;
};

export type ImportConfirmResponse = {
  imported: number;
  skipped: number;
  uncategorised: number;
  flagged: number;
};

async function postImport<T>(path: string, file: File, mapping?: ColumnMapping): Promise<T> {
  const user = getFirebaseAuth()?.currentUser;
  if (!user) {
    throw new Error('You must be signed in to import statements.');
  }
  const token = await user.getIdToken();
  const form = new FormData();
  form.append('file', file);
  if (mapping) {
    form.append('mapping', JSON.stringify(mapping));
  }

  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: form,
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
      // Keep default message
    }
    throw new Error(detail);
  }

  return response.json() as Promise<T>;
}

export function previewImport(file: File, mapping?: ColumnMapping): Promise<ImportPreviewResponse> {
  return postImport<ImportPreviewResponse>('/imports/preview', file, mapping);
}

export function confirmImport(file: File, mapping?: ColumnMapping): Promise<ImportConfirmResponse> {
  return postImport<ImportConfirmResponse>('/imports/confirm', file, mapping);
}
