import { useCallback, useEffect, useMemo, useState } from 'react';
import { addTransaction, listTransactions } from '../api/transactions';
import { AddTransactionModal, CategoryChip } from '../components/finance';
import { SelectField, TextField } from '../components/forms';
import { Pagination, Tabs } from '../components/layout';
import { Button, FeedbackState, Notice } from '../components/ui';
import { CATEGORY_COLORS, TRANSACTION_CATEGORIES, type NewTransactionInput, type TransactionRecord } from '../types/transaction';
import { formatIsoDate, formatPaise } from '../utils/money';

const PAGE_SIZE = 10;
const TYPE_TABS = ['All', 'Credits', 'Debits'] as const;
const CATEGORY_OPTIONS = ['All categories', ...TRANSACTION_CATEGORIES] as const;

export default function TransactionsPage() {
  const [records, setRecords] = useState<TransactionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState(0);
  const [category, setCategory] = useState<string>(CATEGORY_OPTIONS[0]);
  const [page, setPage] = useState(1);
  const [modalOpen, setModalOpen] = useState(false);
  const [toast, setToast] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await listTransactions();
      setRecords(data);
    } catch {
      setError('Could not load transactions right now. Try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const search = query.trim().toLowerCase();
    return records.filter(row => {
      if (tab === 1 && row.direction !== 'credit') return false;
      if (tab === 2 && row.direction !== 'debit') return false;
      if (category !== CATEGORY_OPTIONS[0] && row.category !== category) return false;
      if (search && !row.description.toLowerCase().includes(search)) return false;
      return true;
    });
  }, [records, query, tab, category]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageRows = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  async function handleSave(input: NewTransactionInput) {
    await addTransaction(input);
    const updated = await listTransactions();
    setRecords(updated);
    setPage(1);
    setToast(`Added "${input.description}".`);
  }

  return <section className="grid gap-6">
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Transactions</h1>
        <p className="mt-1 text-sm text-muted">Sample records stored in memory.</p>
      </div>
      <Button variant="primary" icon="plus" onClick={() => setModalOpen(true)}>Add transaction</Button>
    </div>

    <div className="grid gap-4 rounded-panel border border-rule bg-paper p-4 shadow-panel">
      <div className="grid gap-4 sm:grid-cols-[1fr_220px]">
        <TextField
          label="Search"
          icon="search"
          type="search"
          placeholder="Search by description"
          value={query}
          onChange={event => {
            setQuery(event.target.value);
            setPage(1);
          }}
        />
        <SelectField
          label="Category"
          options={CATEGORY_OPTIONS}
          value={category}
          onChange={event => {
            setCategory(event.target.value);
            setPage(1);
          }}
        />
      </div>
      <Tabs
        label="Transaction type"
        tabs={TYPE_TABS}
        active={tab}
        onChange={index => {
          setTab(index);
          setPage(1);
        }}
      >
        {loading ? 'Loading transactions…' : `${filtered.length} matching ${filtered.length === 1 ? 'transaction' : 'transactions'}`}
      </Tabs>
    </div>

    <div className="grid gap-4">
      {loading ? <FeedbackState variant="skeleton" title="Loading transactions" />
        : error ? <FeedbackState variant="error" title="Couldn’t load transactions" description={error} action={{ label: 'Retry', onClick: () => void load() }} />
        : !pageRows.length ? <FeedbackState
          variant="empty"
          title="No transactions found"
          description={records.length ? 'Try clearing your search or filters.' : 'Add your first transaction to get started.'}
          action={records.length ? {
            label: 'Clear filters',
            onClick: () => {
              setQuery('');
              setTab(0);
              setCategory(CATEGORY_OPTIONS[0]);
              setPage(1);
            },
          } : {
            label: 'Add transaction',
            onClick: () => setModalOpen(true),
          }}
        />
        : <>
          {/* Desktop / tablet table */}
          <div className="hidden overflow-x-auto rounded-panel border border-rule bg-paper shadow-panel sm:block" role="region" aria-label="Transactions table" tabIndex={0}>
            <table className="w-full text-start text-sm">
              <thead className="bg-soft text-muted">
                <tr>
                  <th scope="col" className="px-4 py-3 text-start">Date</th>
                  <th scope="col" className="px-4 py-3 text-start">Description</th>
                  <th scope="col" className="px-4 py-3 text-start">Category</th>
                  <th scope="col" className="px-4 py-3 text-end">Amount</th>
                </tr>
              </thead>
              <tbody>
                {pageRows.map(row => <tr key={row.id} className="border-t border-rule">
                  <td className="px-4 py-3 whitespace-nowrap text-muted">{formatIsoDate(row.date)}</td>
                  <th scope="row" className="px-4 py-3 text-start font-semibold">{row.description}</th>
                  <td className="px-4 py-3">
                    <CategoryChip label={row.category} color={CATEGORY_COLORS[row.category] ?? 7} />
                  </td>
                  <td className="px-4 py-3 text-end whitespace-nowrap">
                    <div className="inline-flex items-baseline gap-2">
                      <span className="text-xs font-medium text-muted">{row.direction === 'credit' ? 'Credit' : 'Debit'}</span>
                      <span className={`font-extrabold tabular-nums ${row.direction === 'credit' ? 'text-gain' : 'text-ink'}`}>
                        {formatPaise(row.amountPaise, row.direction)}
                      </span>
                    </div>
                  </td>
                </tr>)}
              </tbody>
            </table>
          </div>

          {/* Mobile stacked cards */}
          <div className="grid gap-3 sm:hidden" role="list" aria-label="Transactions list">
            {pageRows.map(row => <article key={row.id} role="listitem" className="grid gap-2 rounded-panel border border-rule bg-paper p-4 shadow-panel">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-bold break-words">{row.description}</p>
                  <p className="mt-0.5 text-xs text-muted">{formatIsoDate(row.date)}</p>
                </div>
                <div className="shrink-0 text-end">
                  <p className={`text-sm font-extrabold tabular-nums ${row.direction === 'credit' ? 'text-gain' : 'text-ink'}`}>
                    {formatPaise(row.amountPaise, row.direction)}
                  </p>
                  <p className="text-xs font-medium text-muted">{row.direction === 'credit' ? 'Credit' : 'Debit'}</p>
                </div>
              </div>
              <div>
                <CategoryChip label={row.category} color={CATEGORY_COLORS[row.category] ?? 7} />
              </div>
            </article>)}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted">Page {currentPage} of {totalPages}</p>
            <Pagination label="Transaction pages" page={currentPage} total={totalPages} onChange={setPage} />
          </div>
        </>}
    </div>

    <AddTransactionModal open={modalOpen} onClose={() => setModalOpen(false)} onSave={handleSave} />

    {toast && <div aria-live="polite" className="fixed inset-x-4 bottom-24 z-30 ms-auto max-w-sm lg:bottom-4">
      <Notice tone="success" title="Transaction saved" message={toast} onDismiss={() => setToast('')} />
    </div>}
  </section>;
}
