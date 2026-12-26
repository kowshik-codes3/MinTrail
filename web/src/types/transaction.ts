import type { CategoryColor } from '../components/finance';

export type TransactionDirection = 'debit' | 'credit';
export type TransactionSource = 'manual' | 'statement' | 'gmail';

export type TransactionRecord = {
  id: string;
  date: string; // YYYY-MM-DD
  amountPaise: number; // positive integer
  direction: TransactionDirection;
  description: string;
  category: string;
  referenceNo?: string;
  source: TransactionSource;
};

export type NewTransactionInput = Omit<TransactionRecord, 'id' | 'source'>;

export const TRANSACTION_CATEGORIES = [
  'Salary',
  'Housing',
  'Groceries',
  'Transport',
  'Utilities',
  'Dining',
  'Shopping',
  'Health',
  'Other',
] as const;

export const CATEGORY_COLORS: Record<string, CategoryColor> = {
  Salary: 0,
  Housing: 0,
  Groceries: 1,
  Transport: 2,
  Utilities: 3,
  Dining: 4,
  Shopping: 5,
  Health: 6,
  Other: 7,
};
