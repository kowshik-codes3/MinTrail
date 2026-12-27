const GENERIC_NOTES = new Set([
  'upi',
  'upii',
  'upiint',
  'pay',
  'pay vi',
  'paymen',
  'payment',
  'paid via',
  'sent usi',
  'verifi',
  'comple',
  'db',
  'p2v',
  'p2m',
  'p2a',
]);

function normalizeSpaces(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

function isBankCode(value: string): boolean {
  // 4-letter IFSC prefix like SBIN, UTIB, IOBA, CNRB, ICIC, YESB, NSPB, IDIB, PUNB, CIUB
  return /^[A-Z]{4}$/.test(value);
}

/**
 * Shortens Indian UPI narrations such as:
 *   "UPI/P2M/296301159355/SHOP NAME/UPI/YES BANK"     -> "SHOP NAME"
 *   "UPI/P2M/698170379260/OpenAI LL/NSDL PAYM/Mandate//P2V/" -> "OpenAI LL / Mandate"
 *   "UPI/P2A/123456789012/Rahul/SBIN/Dinner/"         -> "Rahul / Dinner"
 * Non-UPI descriptions are returned trimmed as-is.
 */
export function formatTransactionDescription(raw: string): string {
  const trimmed = raw.trim();
  if (!/^UPI\//i.test(trimmed)) return trimmed;

  const parts = trimmed.split('/').map(normalizeSpaces);
  // Standard Axis/Indian bank UPI format: UPI / P2M|P2A / UTR / Payee / (UPI|BankCode|BankName) / [Note] / ...
  const payee = parts[3];
  if (!payee) return trimmed;

  let note = '';
  const slot4 = parts[4] ?? '';
  const slot5 = parts[5] ?? '';

  const isGenericSlot = (val: string) => {
    const lower = val.toLowerCase();
    return !val || GENERIC_NOTES.has(lower) || isBankCode(val) || /bank|paym|nsdl|yesbank/i.test(val);
  };

  if (slot5 && !isGenericSlot(slot5)) {
    note = slot5;
  } else if (slot4 && !isGenericSlot(slot4)) {
    note = slot4;
  }

  return note ? `${payee} / ${note}` : payee;
}
