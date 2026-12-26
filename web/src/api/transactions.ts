import type { NewTransactionInput, TransactionRecord } from '../types/transaction';

const INITIAL_TRANSACTIONS: TransactionRecord[] = [
  { id: 'tx-001', date: '2026-12-25', amountPaise: 14900, direction: 'debit', description: 'Music streaming subscription', category: 'Other', referenceNo: 'UPI-261225-01', source: 'statement' },
  { id: 'tx-002', date: '2026-12-24', amountPaise: 124550, direction: 'debit', description: 'Fresh Basket groceries', category: 'Groceries', referenceNo: 'UPI-261224-08', source: 'statement' },
  { id: 'tx-003', date: '2026-12-23', amountPaise: 99900, direction: 'debit', description: 'Broadband internet bill', category: 'Utilities', referenceNo: 'BB-261223-12', source: 'gmail' },
  { id: 'tx-004', date: '2026-12-22', amountPaise: 48000, direction: 'debit', description: 'Filter coffee and lunch', category: 'Dining', source: 'manual' },
  { id: 'tx-005', date: '2026-12-21', amountPaise: 60000, direction: 'debit', description: 'Metro card recharge', category: 'Transport', referenceNo: 'MET-261221-03', source: 'statement' },
  { id: 'tx-006', date: '2026-12-20', amountPaise: 249900, direction: 'debit', description: 'Winter jacket purchase', category: 'Shopping', referenceNo: 'ORD-88213', source: 'gmail' },
  { id: 'tx-007', date: '2026-12-19', amountPaise: 85000, direction: 'debit', description: 'Pharmacy medicines', category: 'Health', source: 'manual' },
  { id: 'tx-008', date: '2026-12-18', amountPaise: 215000, direction: 'debit', description: 'Electricity bill', category: 'Utilities', referenceNo: 'EB-261218-44', source: 'statement' },
  { id: 'tx-009', date: '2026-12-17', amountPaise: 32000, direction: 'debit', description: 'Auto ride to office', category: 'Transport', source: 'manual' },
  { id: 'tx-010', date: '2026-12-16', amountPaise: 168000, direction: 'debit', description: 'Weekend family dinner', category: 'Dining', referenceNo: 'UPI-261216-22', source: 'statement' },
  { id: 'tx-011', date: '2026-12-15', amountPaise: 450000, direction: 'credit', description: 'Freelance UI review', category: 'Other', referenceNo: 'INV-2026-14', source: 'gmail' },
  { id: 'tx-012', date: '2026-12-14', amountPaise: 94500, direction: 'debit', description: 'Monthly dairy and vegetables', category: 'Groceries', source: 'statement' },
  { id: 'tx-013', date: '2026-12-12', amountPaise: 189900, direction: 'debit', description: 'Phone mobile recharge', category: 'Utilities', referenceNo: 'TEL-261212-09', source: 'statement' },
  { id: 'tx-014', date: '2026-12-10', amountPaise: 250000, direction: 'debit', description: 'Laptop EMI instalment', category: 'Other', referenceNo: 'EMI-DEC-04', source: 'statement' },
  { id: 'tx-015', date: '2026-12-09', amountPaise: 62000, direction: 'debit', description: 'Cab to railway station', category: 'Transport', source: 'gmail' },
  { id: 'tx-016', date: '2026-12-08', amountPaise: 150000, direction: 'debit', description: 'Dental check-up', category: 'Health', source: 'manual' },
  { id: 'tx-017', date: '2026-12-07', amountPaise: 135000, direction: 'debit', description: 'Supermarket staples', category: 'Groceries', referenceNo: 'UPI-261207-17', source: 'statement' },
  { id: 'tx-018', date: '2026-12-06', amountPaise: 78000, direction: 'debit', description: 'Bakery and snacks', category: 'Dining', source: 'manual' },
  { id: 'tx-019', date: '2026-12-05', amountPaise: 1850000, direction: 'debit', description: 'Monthly apartment rent', category: 'Housing', referenceNo: 'RENT-DEC26', source: 'statement' },
  { id: 'tx-020', date: '2026-12-04', amountPaise: 120000, direction: 'credit', description: 'Meal card reimbursement', category: 'Salary', referenceNo: 'HR-REIMB-12', source: 'gmail' },
  { id: 'tx-021', date: '2026-12-03', amountPaise: 329900, direction: 'debit', description: 'Running shoes', category: 'Shopping', referenceNo: 'ORD-87102', source: 'gmail' },
  { id: 'tx-022', date: '2026-12-02', amountPaise: 42000, direction: 'debit', description: 'Cooking gas cylinder refill', category: 'Utilities', source: 'manual' },
  { id: 'tx-023', date: '2026-12-01', amountPaise: 12500000, direction: 'credit', description: 'Monthly net salary', category: 'Salary', referenceNo: 'SAL-2026-12', source: 'statement' },
  { id: 'tx-024', date: '2026-11-29', amountPaise: 225000, direction: 'debit', description: 'Society maintenance fee', category: 'Housing', referenceNo: 'SOC-NOV26', source: 'statement' },
  { id: 'tx-025', date: '2026-11-28', amountPaise: 180000, direction: 'credit', description: 'Savings interest credit', category: 'Other', referenceNo: 'INT-Q3-26', source: 'statement' },
];

let store: TransactionRecord[] = [...INITIAL_TRANSACTIONS];
let nextId = store.length + 1;

function delay(ms: number): Promise<void> {
  return new Promise(resolve => window.setTimeout(resolve, ms));
}

export async function listTransactions(): Promise<TransactionRecord[]> {
  await delay(180);
  return [...store].sort((a, b) => (a.date === b.date ? b.id.localeCompare(a.id) : b.date.localeCompare(a.date)));
}

export async function addTransaction(input: NewTransactionInput): Promise<TransactionRecord> {
  await delay(150);
  const record: TransactionRecord = {
    ...input,
    id: `tx-${String(nextId++).padStart(3, '0')}`,
    source: 'manual',
  };
  store = [record, ...store];
  return record;
}
