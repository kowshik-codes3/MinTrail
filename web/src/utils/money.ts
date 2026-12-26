import { formatDate } from '../finance';
import type { TransactionDirection } from '../types/transaction';

const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/**
 * Converts a rupee string (e.g. "1250", "1250.5", "1250.50") to integer paise
 * without floating-point arithmetic. Returns null if invalid or <= 0.
 */
export function rupeesToPaise(input: string): number | null {
  const cleaned = input.trim().replaceAll(',', '');
  if (!/^\d+(?:\.\d{1,2})?$/.test(cleaned)) return null;
  const [rupeesPart, paisePart = ''] = cleaned.split('.');
  const rupees = BigInt(rupeesPart);
  const paise = BigInt(paisePart.padEnd(2, '0'));
  const total = rupees * 100n + paise;
  if (total <= 0n || total > BigInt(Number.MAX_SAFE_INTEGER)) return null;
  return Number(total);
}

/**
 * Formats integer paise as Indian Rupees (e.g. "₹1,25,000.00").
 * When direction is provided, prepends "+" for credit or "-" for debit.
 */
export function formatPaise(amountPaise: number, direction?: TransactionDirection): string {
  const rupees = Math.trunc(amountPaise) / 100;
  const formatted = inrFormatter.format(rupees);
  if (!direction) return formatted;
  return `${direction === 'credit' ? '+' : '-'}${formatted}`;
}

/** Formats an ISO date string (YYYY-MM-DD) as "25 Dec 2026". */
export function formatIsoDate(iso: string): string {
  const [year, month, day] = iso.split('-').map(Number);
  return formatDate(new Date(Date.UTC(year, month - 1, day)));
}

/** Returns today's local date as YYYY-MM-DD. */
export function todayIsoDate(): string {
  const now = new Date();
  const year = String(now.getFullYear());
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
