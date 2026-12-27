import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { fetchCategories, recategoriseAll } from '../api/review';
import {
  addTransaction,
  searchTransactions,
  updateTransactionCategory,
  type SearchChip,
  type TransactionSearchResult,
  type TransactionSort,
} from '../api/transactions';
import { AddTransactionModal, CategoryChip, TransactionSearchBar } from '../components/finance';
import { Pagination, Tabs } from '../components/layout';
import { Badge, Button, FeedbackState, Icon, Notice } from '../components/ui';
import { CATEGORY_COLORS, TRANSACTION_CATEGORIES, type NewTransactionInput, type TransactionRecord } from '../types/transaction';
import { formatTransactionDescription } from '../utils/description';
import { formatIsoDate, formatPaise } from '../utils/money';

const PAGE_SIZE = 10;
const TYPE_TABS = ['All', 'Credits', 'Debits'] as const;

function rupeesToPaiseOrUndefined(raw: string): number | undefined {
  const cleaned = raw.replace(/,/g, '').trim();
  if (!cleaned) return undefined;
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num < 0) return undefined;
  return Math.round(num * 100);
}

function monthToBounds(month: string): { from?: string; to?: string } {
  const m = /^(\d{4})-(\d{2})$/.exec(month);
  if (!m) return {};
  const year = Number(m[1]);
  const mo = Number(m[2]);
  if (mo < 1 || mo > 12) return {};
  const lastDay = new Date(year, mo, 0).getDate();
  return {
    from: `${m[1]}-${m[2]}-01`,
    to: `${m[1]}-${m[2]}-${String(lastDay).padStart(2, '0')}`,
  };
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function highlightMatch(text: string, term: string): ReactNode {
  const cleaned = term.trim();
  if (!cleaned) return text;
  const parts = text.split(new RegExp(`(${escapeRegExp(cleaned)})`, 'gi'));
  return parts.map((part, idx) =>
    part.toLowerCase() === cleaned.toLowerCase() ? (
      <mark key={idx} className="rounded bg-lilac px-0.5 text-ink">
        {part}
      </mark>
    ) : (
      part
    ),
  );
}

export default function TransactionsPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const urlQuery = searchParams.get('q') ?? '';
  const urlMonth = searchParams.get('month') ?? '';
  const monthBounds = useMemo(() => monthToBounds(urlMonth), [urlMonth]);

  const urlDateFrom = searchParams.get('date_from') ?? monthBounds.from ?? '';
  const urlDateTo = searchParams.get('date_to') ?? monthBounds.to ?? '';
  const urlCategory = searchParams.get('category') ?? 'All categories';
  const urlDirection = searchParams.get('direction') ?? '';
  const urlPayee = searchParams.get('payee') ?? '';
  const urlAmountMin = searchParams.get('amount_min') ?? '';
  const urlAmountMax = searchParams.get('amount_max') ?? '';
  const urlRecurring = searchParams.get('recurring') === 'true';
  const urlSort = (searchParams.get('sort') as TransactionSort | null) ?? (urlQuery ? 'relevance' : 'date_desc');
  const urlPage = Math.max(1, Number(searchParams.get('page') ?? '1') || 1);

  const [queryInput, setQueryInput] = useState(urlQuery);
  const [availableCategories, setAvailableCategories] = useState<string[]>([...TRANSACTION_CATEGORIES]);
  const [result, setResult] = useState<TransactionSearchResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [recatBusy, setRecatBusy] = useState(false);
  const [toast, setToast] = useState('');

  // Keep local search box synced when URL changes externally (back/forward/clear)
  useEffect(() => {
    setQueryInput(urlQuery);
  }, [urlQuery]);

  const updateParams = useCallback(
    (patch: Record<string, string | null | undefined>, resetPage = true) => {
      setSearchParams(prev => {
        const next = new URLSearchParams(prev);
        for (const [k, v] of Object.entries(patch)) {
          if (v === null || v === undefined || v === '') next.delete(k);
          else next.set(k, v);
        }
        if (resetPage) next.set('page', '1');
        return next;
      }, { replace: true });
    },
    [setSearchParams],
  );

  // Debounce typing into URL query param
  useEffect(() => {
    if (queryInput === urlQuery) return;
    const timer = window.setTimeout(() => {
      updateParams({ q: queryInput.trim() || null }, true);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [queryInput, urlQuery, updateParams]);

  useEffect(() => {
    void fetchCategories()
      .then(cats => {
        if (cats.length) setAvailableCategories(cats.map(c => c.name));
      })
      .catch(() => {
        // Fallback stays TRANSACTION_CATEGORIES
      });
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await searchTransactions({
        q: urlQuery || undefined,
        date_from: urlDateFrom || undefined,
        date_to: urlDateTo || undefined,
        amount_min_paise: rupeesToPaiseOrUndefined(urlAmountMin),
        amount_max_paise: rupeesToPaiseOrUndefined(urlAmountMax),
        category: urlCategory !== 'All categories' ? urlCategory : undefined,
        direction: urlDirection === 'debit' || urlDirection === 'credit' ? urlDirection : undefined,
        payee: urlPayee || undefined,
        recurring: urlRecurring ? true : undefined,
        sort: urlSort,
        page: urlPage,
        page_size: PAGE_SIZE,
      });
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load transactions right now. Try again.');
    } finally {
      setLoading(false);
    }
  }, [urlQuery, urlDateFrom, urlDateTo, urlAmountMin, urlAmountMax, urlCategory, urlDirection, urlPayee, urlRecurring, urlSort, urlPage]);

  useEffect(() => {
    void load();
  }, [load]);

  const tab = urlDirection === 'credit' ? 1 : urlDirection === 'debit' ? 2 : 0;
  const pageRows = result?.items ?? [];
  const totalCount = result?.totalCount ?? 0;
  const totalPages = result?.totalPages ?? 1;
  const currentPage = result?.page ?? urlPage;
  const highlightTerm = result?.parsedFilters.text ?? '';
  const chips: SearchChip[] = result?.chips ?? [];

  function handleRemoveChip(key: string) {
    if (key === 'date') {
      updateParams({ date_from: null, date_to: null, month: null, q: urlDateFrom || urlDateTo ? urlQuery : null });
      if (!urlDateFrom && !urlDateTo) {
        setQueryInput('');
        updateParams({ q: null, date_from: null, date_to: null, month: null });
      }
    } else if (key === 'amount' || key === 'amount_min' || key === 'amount_max') {
      if (urlAmountMin || urlAmountMax) {
        updateParams({ amount_min: null, amount_max: null });
      } else {
        setQueryInput('');
        updateParams({ q: null, amount_min: null, amount_max: null });
      }
    } else if (key === 'direction') {
      if (urlDirection) updateParams({ direction: null });
      else {
        setQueryInput('');
        updateParams({ q: null, direction: null });
      }
    } else if (key === 'category') {
      if (urlCategory !== 'All categories') updateParams({ category: null });
      else {
        setQueryInput('');
        updateParams({ q: null, category: null });
      }
    } else if (key === 'payee') {
      updateParams({ payee: null });
    } else if (key === 'recurring') {
      if (urlRecurring) updateParams({ recurring: null });
      else {
        setQueryInput('');
        updateParams({ q: null, recurring: null });
      }
    }
  }

  function handleClearAll() {
    setQueryInput('');
    setSearchParams({}, { replace: true });
  }

  async function handleSave(input: NewTransactionInput) {
    await addTransaction(input);
    await load();
    setToast(`Added "${input.description}".`);
  }

  async function handleCategoryChange(row: TransactionRecord, nextCategory: string) {
    if (row.category === nextCategory) return;
    setSavingId(row.id);
    setError('');
    try {
      const updated = await updateTransactionCategory(row.id, nextCategory);
      setResult(prev =>
        prev
          ? {
              ...prev,
              items: prev.items.map(item => (item.id === row.id ? { ...item, ...updated } : item)),
            }
          : prev,
      );
      setToast(`Saved "${nextCategory}" for future "${row.payeeName || row.description}" imports.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update category.');
    } finally {
      setSavingId(null);
    }
  }

  async function handleRecategorise() {
    setRecatBusy(true);
    setError('');
    try {
      const res = await recategoriseAll();
      await load();
      setToast(
        `Re-run done: ${res.before_categorised} → ${res.after_categorised} categorised (${res.distinct_uncategorised_payees} payees left).`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not re-run categorisation.');
    } finally {
      setRecatBusy(false);
    }
  }

  return (
    <section className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Transactions</h1>
          <p className="mt-1 text-sm text-muted">
            <Link to="/review" className="font-semibold text-primary underline underline-offset-4">
              Review uncategorised payees
            </Link>{' '}
            to label groups at once.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" loading={recatBusy} onClick={() => void handleRecategorise()}>
            Re-run categorisation
          </Button>
          <Button variant="primary" icon="plus" onClick={() => setModalOpen(true)}>
            Add transaction
          </Button>
        </div>
      </div>

      {/* Unified search bar with suggestions, parsed chips & collapsible filters */}
      <div className="grid gap-4 rounded-panel border border-rule bg-paper p-4 shadow-panel">
        <TransactionSearchBar
          value={queryInput}
          onChange={setQueryInput}
          onSubmitQuery={val => updateParams({ q: val.trim() || null }, true)}
          onSelectPayee={payee => {
            setQueryInput('');
            updateParams({ payee, q: null }, true);
          }}
          onSelectCategory={cat => {
            setQueryInput('');
            updateParams({ category: cat, q: null }, true);
          }}
          chips={chips}
          onRemoveChip={handleRemoveChip}
          onClearAll={handleClearAll}
          categories={availableCategories}
          category={urlCategory}
          onCategoryChange={val => updateParams({ category: val === 'All categories' ? null : val }, true)}
          dateFrom={urlDateFrom}
          onDateFromChange={val => updateParams({ date_from: val || null, month: null }, true)}
          dateTo={urlDateTo}
          onDateToChange={val => updateParams({ date_to: val || null, month: null }, true)}
          amountMin={urlAmountMin}
          onAmountMinChange={val => updateParams({ amount_min: val.trim() || null }, true)}
          amountMax={urlAmountMax}
          onAmountMaxChange={val => updateParams({ amount_max: val.trim() || null }, true)}
          recurring={urlRecurring}
          onRecurringChange={val => updateParams({ recurring: val ? 'true' : null }, true)}
          sort={urlSort}
          onSortChange={val => updateParams({ sort: val }, true)}
        />

        <Tabs
          label="Transaction type"
          tabs={TYPE_TABS}
          active={tab}
          onChange={index => {
            const nextDir = index === 1 ? 'credit' : index === 2 ? 'debit' : null;
            updateParams({ direction: nextDir }, true);
          }}
        >
          {loading ? 'Searching transactions…' : `${totalCount} matching ${totalCount === 1 ? 'transaction' : 'transactions'}`}
        </Tabs>
      </div>

      {/* Totals across ALL matching rows */}
      {!loading && !error && (
        <div className="grid gap-3 sm:grid-cols-3">
          <article className="rounded-panel border border-rule bg-paper p-4 shadow-panel">
            <p className="text-xs font-semibold text-muted uppercase">Matching transactions</p>
            <p className="mt-1 text-2xl font-extrabold tabular-nums">{totalCount}</p>
          </article>
          <article className="rounded-panel border border-rule bg-paper p-4 shadow-panel">
            <p className="text-xs font-semibold text-muted uppercase">Total spent (all matches)</p>
            <p className="mt-1 text-2xl font-extrabold tabular-nums text-ink">
              {formatPaise(result?.totalSpentPaise ?? 0)}
            </p>
          </article>
          <article className="rounded-panel border border-rule bg-paper p-4 shadow-panel">
            <p className="text-xs font-semibold text-muted uppercase">Total received (all matches)</p>
            <p className="mt-1 text-2xl font-extrabold tabular-nums text-gain">
              {formatPaise(result?.totalReceivedPaise ?? 0)}
            </p>
          </article>
        </div>
      )}

      <div className="grid gap-4">
        {loading ? (
          <FeedbackState variant="skeleton" title="Searching transactions" />
        ) : error ? (
          <FeedbackState
            variant="error"
            title="Couldn’t load transactions"
            description={error}
            action={{ label: 'Retry', onClick: () => void load() }}
          />
        ) : !pageRows.length ? (
          <FeedbackState
            variant="empty"
            title="No matching transactions"
            description={
              urlQuery || chips.length
                ? `Nothing matched${urlQuery ? ` "${urlQuery}"` : ''}${chips.length ? ` with ${chips.length} active ${chips.length === 1 ? 'filter' : 'filters'}` : ''}. Try removing a filter or checking for a shorter payee name.`
                : 'Add your first transaction or import a bank statement to get started.'
            }
            action={
              urlQuery || chips.length
                ? { label: 'Clear search & filters', onClick: handleClearAll }
                : { label: 'Add transaction', onClick: () => setModalOpen(true) }
            }
          />
        ) : (
          <>
            {/* Desktop / tablet table */}
            <div
              className="hidden overflow-x-auto rounded-panel border border-rule bg-paper shadow-panel sm:block"
              role="region"
              aria-label="Transactions table"
              tabIndex={0}
            >
              <table className="w-full text-start text-sm">
                <thead className="bg-soft text-muted">
                  <tr>
                    <th scope="col" className="px-4 py-3 text-start">
                      Date
                    </th>
                    <th scope="col" className="px-4 py-3 text-start">
                      Description
                    </th>
                    <th scope="col" className="px-4 py-3 text-start">
                      Category
                    </th>
                    <th scope="col" className="px-4 py-3 text-end">
                      Amount
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {pageRows.map(row => {
                    const displayTitle = row.payeeName || formatTransactionDescription(row.description);
                    return (
                      <tr key={row.id} className="border-t border-rule">
                        <td className="px-4 py-3 whitespace-nowrap text-muted">{formatIsoDate(row.date)}</td>
                        <th scope="row" title={row.description} className="px-4 py-3 text-start font-semibold">
                          <div className="flex flex-wrap items-center gap-2">
                            <span>{highlightMatch(displayTitle, highlightTerm)}</span>
                            {row.isMandate && (
                              <Badge tone="pending" icon="clock">
                                Recurring
                              </Badge>
                            )}
                            {row.matchType === 'fuzzy' && <Badge tone="info">Fuzzy match</Badge>}
                          </div>
                          {(row.noteHint || row.referenceNo) && (
                            <p className="mt-0.5 text-xs font-normal text-muted">
                              {row.noteHint && <span>{highlightMatch(row.noteHint, highlightTerm)}</span>}
                              {row.noteHint && row.referenceNo && <span> · </span>}
                              {row.referenceNo && <span>Ref: {highlightMatch(row.referenceNo, highlightTerm)}</span>}
                            </p>
                          )}
                        </th>
                        <td className="px-4 py-3">
                          <div className="relative inline-flex items-center gap-2">
                            <CategoryChip label="" color={CATEGORY_COLORS[row.category] ?? 7} />
                            <select
                              aria-label={`Category for ${row.description}`}
                              value={row.category}
                              disabled={savingId === row.id}
                              onChange={event => void handleCategoryChange(row, event.target.value)}
                              className="min-h-11 appearance-none rounded-field border border-control bg-canvas ps-2.5 pe-7 text-xs font-semibold disabled:cursor-not-allowed disabled:border-rule disabled:bg-soft disabled:text-muted"
                            >
                              {availableCategories.map(cat => (
                                <option key={cat} value={cat}>
                                  {cat}
                                </option>
                              ))}
                            </select>
                            <Icon
                              name="chevron"
                              className="pointer-events-none absolute inset-e-2 top-1/2 size-3.5 -translate-y-1/2 text-muted"
                            />
                          </div>
                        </td>
                        <td className="px-4 py-3 text-end whitespace-nowrap">
                          <div className="inline-flex items-baseline gap-2">
                            <span className="text-xs font-medium text-muted">
                              {row.direction === 'credit' ? 'Credit' : 'Debit'}
                            </span>
                            <span
                              className={`font-extrabold tabular-nums ${row.direction === 'credit' ? 'text-gain' : 'text-ink'}`}
                            >
                              {formatPaise(row.amountPaise, row.direction)}
                            </span>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile stacked cards */}
            <div className="grid gap-3 sm:hidden" role="list" aria-label="Transactions list">
              {pageRows.map(row => {
                const displayTitle = row.payeeName || formatTransactionDescription(row.description);
                return (
                  <article key={row.id} role="listitem" className="grid gap-2 rounded-panel border border-rule bg-paper p-4 shadow-panel">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p title={row.description} className="flex flex-wrap items-center gap-1.5 text-sm font-bold break-words">
                          <span>{highlightMatch(displayTitle, highlightTerm)}</span>
                          {row.isMandate && (
                            <Badge tone="pending" icon="clock">
                              Recurring
                            </Badge>
                          )}
                          {row.matchType === 'fuzzy' && <Badge tone="info">Fuzzy</Badge>}
                        </p>
                        <p className="mt-0.5 text-xs text-muted">{formatIsoDate(row.date)}</p>
                        {row.noteHint && (
                          <p className="mt-0.5 text-xs text-muted">{highlightMatch(row.noteHint, highlightTerm)}</p>
                        )}
                      </div>
                      <div className="shrink-0 text-end">
                        <p className={`text-sm font-extrabold tabular-nums ${row.direction === 'credit' ? 'text-gain' : 'text-ink'}`}>
                          {formatPaise(row.amountPaise, row.direction)}
                        </p>
                        <p className="text-xs font-medium text-muted">{row.direction === 'credit' ? 'Credit' : 'Debit'}</p>
                      </div>
                    </div>
                    <div className="relative flex w-fit items-center gap-2">
                      <CategoryChip label="" color={CATEGORY_COLORS[row.category] ?? 7} />
                      <select
                        aria-label={`Category for ${row.description}`}
                        value={row.category}
                        disabled={savingId === row.id}
                        onChange={event => void handleCategoryChange(row, event.target.value)}
                        className="min-h-11 appearance-none rounded-field border border-control bg-canvas ps-2.5 pe-7 text-xs font-semibold disabled:cursor-not-allowed disabled:border-rule disabled:bg-soft disabled:text-muted"
                      >
                        {availableCategories.map(cat => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                      <Icon
                        name="chevron"
                        className="pointer-events-none absolute inset-e-2 top-1/2 size-3.5 -translate-y-1/2 text-muted"
                      />
                    </div>
                  </article>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted">
                Page {currentPage} of {totalPages}
              </p>
              <Pagination
                label="Transaction pages"
                page={currentPage}
                total={totalPages}
                onChange={nextPage => updateParams({ page: String(nextPage) }, false)}
              />
            </div>
          </>
        )}
      </div>

      <AddTransactionModal open={modalOpen} onClose={() => setModalOpen(false)} onSave={handleSave} />

      {toast && (
        <div aria-live="polite" className="fixed inset-x-4 bottom-24 z-30 ms-auto max-w-sm lg:bottom-4">
          <Notice tone="success" title="Transaction saved" message={toast} onDismiss={() => setToast('')} />
        </div>
      )}
    </section>
  );
}
