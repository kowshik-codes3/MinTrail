import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { deleteBudget, fetchDashboard, saveBudget, type BudgetProgress, type DashboardResponse } from '../api/dashboard';
import { fetchCategories, type CategoryItem } from '../api/review';
import { CategoryChip, FinanceCard, FinanceChart, ProgressBar, type CategoryColor, type ChartPoint } from '../components/finance';
import { SelectField, TextField } from '../components/forms';
import { Badge, Button, FeedbackState, Modal, Notice } from '../components/ui';
import { CATEGORY_COLORS } from '../types/transaction';
import { formatTransactionDescription } from '../utils/description';
import { formatIsoDate, formatPaise, rupeesToPaise } from '../utils/money';

const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function formatMonthLabel(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  if (!y || !m) return ym;
  return `${MONTH_LABELS[m - 1]} ${y}`;
}

function formatDelta(pct: number | null, prevPaise: number): string {
  if (prevPaise === 0) return 'No data last month';
  if (pct === null) return `Last month ${formatPaise(prevPaise)}`;
  const sign = pct > 0 ? '+' : '';
  return `${sign}${pct}% vs last month`;
}

export default function DashboardPage() {
  const navigate = useNavigate();
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [month, setMonth] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  // Budget modal state
  const [budgetModalOpen, setBudgetModalOpen] = useState(false);
  const [budgetCategory, setBudgetCategory] = useState('Groceries');
  const [budgetAmount, setBudgetAmount] = useState('');
  const [budgetError, setBudgetError] = useState('');
  const [savingBudget, setSavingBudget] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<BudgetProgress | null>(null);

  const load = useCallback(async (selected?: string) => {
    setLoading(true);
    setError('');
    try {
      const [dash, cats] = await Promise.all([
        fetchDashboard(selected || undefined),
        fetchCategories(),
      ]);
      setData(dash);
      setMonth(dash.selected_month);
      setCategories(cats);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function openNewBudget(existing?: BudgetProgress) {
    setBudgetCategory(existing ? existing.category : (spendingCategories[0] ?? 'Groceries'));
    setBudgetAmount(existing ? String(existing.limit_paise / 100) : '');
    setBudgetError('');
    setBudgetModalOpen(true);
  }

  async function handleSaveBudget(event: FormEvent) {
    event.preventDefault();
    const limitPaise = rupeesToPaise(budgetAmount);
    if (!budgetAmount.trim()) {
      setBudgetError('Enter a monthly limit.');
      return;
    }
    if (limitPaise === null) {
      setBudgetError('Enter an amount above 0 with at most 2 decimals.');
      return;
    }
    setSavingBudget(true);
    setBudgetError('');
    try {
      await saveBudget(budgetCategory, limitPaise);
      setBudgetModalOpen(false);
      setToast(`Saved budget for ${budgetCategory}.`);
      await load(month);
    } catch (err) {
      setBudgetError(err instanceof Error ? err.message : 'Could not save budget.');
    } finally {
      setSavingBudget(false);
    }
  }

  async function handleDeleteBudget() {
    if (!deleteTarget) return;
    try {
      await deleteBudget(deleteTarget.id);
      setToast(`Deleted budget for ${deleteTarget.category}.`);
      setDeleteTarget(null);
      await load(month);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete budget.');
    }
  }

  const spendingCategories = categories.filter(c => c.counts_as_spending && c.name !== 'Uncategorised').map(c => c.name);
  const monthOptions = data
    ? Array.from(new Set([data.selected_month, ...data.available_months])).sort().reverse()
    : [];

  const donutData: ChartPoint[] = (data?.by_category ?? []).map(item => ({
    label: item.category,
    value: item.amount_paise / 100,
    color: (CATEGORY_COLORS[item.category] ?? 7) as CategoryColor,
  }));

  const trendData: ChartPoint[] = (data?.trend ?? []).map((item, idx) => ({
    label: item.label,
    value: item.spending_paise / 100,
    color: (idx % 8) as CategoryColor,
  }));

  const hasAnyTransactions = Boolean(data && (data.available_months.length > 0 || data.recent_transactions.length > 0));

  return <section className="grid gap-6">
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Dashboard</h1>
        <p className="mt-1 text-sm text-muted">Monthly summary calculated from your saved transactions.</p>
      </div>
      {monthOptions.length > 0 && <div className="w-full sm:w-48">
        <SelectField
          label="Month"
          options={monthOptions.map(formatMonthLabel)}
          value={formatMonthLabel(month)}
          onChange={e => {
            const idx = monthOptions.map(formatMonthLabel).indexOf(e.target.value);
            const nextMonth = monthOptions[idx];
            if (nextMonth) {
              setMonth(nextMonth);
              void load(nextMonth);
            }
          }}
        />
      </div>}
    </div>

    {loading ? <div className="grid gap-4 sm:grid-cols-3">
      <FinanceCard variant="stat" title="Income" amount={0} detail="" loading />
      <FinanceCard variant="stat" title="Spending" amount={0} detail="" loading />
      <FinanceCard variant="stat" title="Net saved" amount={0} detail="" loading />
    </div>
      : error ? <FeedbackState variant="error" title="Couldn’t load dashboard" description={error} action={{ label: 'Retry', onClick: () => void load(month) }} />
      : !data || !hasAnyTransactions ? <div className="motion-enter rounded-panel border border-rule bg-paper p-6 shadow-panel">
        <FeedbackState
          variant="empty"
          title="No dashboard summaries yet"
          description="Import a bank statement or add transactions to see your monthly overview."
          action={{ label: 'Go to transactions', onClick: () => navigate('/transactions') }}
        />
      </div>
      : <div className="motion-enter grid gap-6">
        {/* Stat cards */}
        <div className="grid gap-4 sm:grid-cols-3">
          <FinanceCard
            variant="stat"
            title="Income"
            amount={data.income_paise / 100}
            detail={formatDelta(data.income_change_pct, data.prev_income_paise)}
          />
          <FinanceCard
            variant="stat"
            title="Spending"
            amount={data.spending_paise / 100}
            detail={formatDelta(data.spending_change_pct, data.prev_spending_paise)}
          />
          <FinanceCard
            variant="stat"
            title="Net saved"
            amount={data.net_saved_paise / 100}
            amountClassName={data.net_saved_paise < 0 ? 'text-danger' : ''}
            detail={formatDelta(data.net_saved_change_pct, data.prev_net_saved_paise)}
          />
        </div>

        {/* Charts */}
        <div className="grid gap-4 lg:grid-cols-2">
          <article className="grid gap-4 rounded-panel border border-rule bg-paper p-4 shadow-panel sm:p-6">
            <div>
              <h2 className="text-lg font-extrabold">Spending by category</h2>
              <p className="mt-0.5 text-xs text-muted">Excludes transfers, investments, and people.</p>
            </div>
            <FinanceChart
              title="Spending by category"
              variant="donut"
              data={donutData}
              emptyMessage="No spending recorded for this month."
            />
            {data.by_category.length > 0 && <ul className="grid gap-2 border-t border-rule pt-4" aria-label="Category breakdown links">
              {data.by_category.map(item => <li key={item.category}>
                <Link
                  to={`/transactions?category=${encodeURIComponent(item.category)}&month=${encodeURIComponent(data.selected_month)}`}
                  className="flex min-h-11 items-center justify-between gap-2 rounded-field px-2 text-sm hover:bg-soft"
                >
                  <CategoryChip label={item.category} color={CATEGORY_COLORS[item.category] ?? 7} />
                  <span className="flex items-center gap-3 tabular-nums">
                    <span className="text-xs text-muted">{item.percent}%</span>
                    <strong className="font-bold">{formatPaise(item.amount_paise)}</strong>
                  </span>
                </Link>
              </li>)}
            </ul>}
          </article>

          <article className="grid gap-4 rounded-panel border border-rule bg-paper p-4 shadow-panel sm:p-6">
            <div>
              <h2 className="text-lg font-extrabold">6-month spending trend</h2>
              <p className="mt-0.5 text-xs text-muted">Monthly spending ending {formatMonthLabel(data.selected_month)}.</p>
            </div>
            <FinanceChart
              title="6-month spending trend"
              variant="line"
              data={trendData}
            />
          </article>
        </div>

        {/* Category budgets */}
        <article className="grid gap-4 rounded-panel border border-rule bg-paper p-4 shadow-panel sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-extrabold">Category budgets</h2>
              <p className="mt-0.5 text-xs text-muted">Under 80% normal · 80–100% near limit · over 100% over limit.</p>
            </div>
            <Button variant="secondary" icon="plus" onClick={() => openNewBudget()}>Set budget</Button>
          </div>
          {!data.budgets.length ? <FeedbackState variant="empty" title="No budgets set" description="Set a monthly limit for any spending category to track it here." />
            : <div className="grid gap-4 sm:grid-cols-2">
              {data.budgets.map(b => <div key={b.id} className="grid gap-3 rounded-field border border-rule bg-canvas p-4">
                <div className="flex items-center justify-between gap-2">
                  <CategoryChip label={b.category} color={CATEGORY_COLORS[b.category] ?? 7} />
                  <div className="flex gap-1">
                    <Button size="small" variant="ghost" onClick={() => openNewBudget(b)}>Edit</Button>
                    <Button size="small" variant="ghost" onClick={() => setDeleteTarget(b)}>Delete</Button>
                  </div>
                </div>
                <ProgressBar value={b.percent} label="Spent" status={b.status} />
                <p className="text-xs text-muted tabular-nums">
                  <strong className="text-ink">{formatPaise(b.spent_paise)}</strong> of {formatPaise(b.limit_paise)}
                </p>
              </div>)}
            </div>}
        </article>

        {/* Upcoming commitments */}
        <article className="grid gap-4 rounded-panel border border-rule bg-paper p-4 shadow-panel sm:p-6">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-extrabold">Upcoming commitments</h2>
              <p className="mt-0.5 text-xs text-muted">Confirmed bills, EMIs, subscriptions, and SIPs due soon.</p>
            </div>
            <Link to="/commitments" className="text-sm font-semibold text-primary underline underline-offset-4">Manage</Link>
          </div>
          {!data.upcoming_commitments?.length ? <FeedbackState variant="empty" title="No upcoming payments" description="Confirm recurring suggestions on the Commitments page to see reminders here." action={{ label: 'Open commitments', onClick: () => navigate('/commitments') }} />
            : <ul className="grid gap-2">
              {data.upcoming_commitments.map(c => <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 rounded-field border border-rule bg-canvas p-3 text-sm">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="font-bold">{c.name}</p>
                    <Badge tone="category">{c.type}</Badge>
                    {c.due_state === 'overdue' && <Badge tone="danger" icon="alert">Overdue</Badge>}
                    {c.due_state === 'due_7' && <Badge tone="pending" icon="clock">Due in 7d</Badge>}
                    {c.due_state === 'due_30' && <Badge tone="info" icon="info">Due in 30d</Badge>}
                    {c.due_state === 'no_recent_data' && <Badge tone="category" icon="info">No recent data</Badge>}
                  </div>
                  <p className="text-xs text-muted">Due {formatIsoDate(c.next_due_date)} · {c.frequency}</p>
                </div>
                <strong className="shrink-0 font-extrabold tabular-nums">{formatPaise(c.amount_paise)}</strong>
              </li>)}
            </ul>}
        </article>

        {/* Top payees & Recent transactions */}
        <div className="grid gap-4 lg:grid-cols-2">
          <article className="grid gap-4 rounded-panel border border-rule bg-paper p-4 shadow-panel sm:p-6">
            <h2 className="text-lg font-extrabold">Top 5 payees</h2>
            {!data.top_payees.length ? <FeedbackState variant="empty" title="No payees yet" description="Spending payees will appear here." />
              : <ul className="grid gap-2">
                {data.top_payees.map(p => <li key={p.payee_key} className="flex items-center justify-between gap-3 rounded-field border border-rule bg-canvas p-3 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-bold">{p.payee_name}</p>
                    <p className="text-xs text-muted">{p.count} transaction{p.count === 1 ? '' : 's'}</p>
                  </div>
                  <strong className="shrink-0 font-extrabold tabular-nums">{formatPaise(p.amount_paise)}</strong>
                </li>)}
              </ul>}
          </article>

          <article className="grid gap-4 rounded-panel border border-rule bg-paper p-4 shadow-panel sm:p-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-extrabold">Recent transactions</h2>
              <Link to="/transactions" className="text-sm font-semibold text-primary underline underline-offset-4">View all</Link>
            </div>
            {!data.recent_transactions.length ? <FeedbackState variant="empty" title="No transactions this month" description="Pick another month or add a transaction." />
              : <ul className="grid gap-2">
                {data.recent_transactions.map(tx => <li key={tx.id} className="flex items-center justify-between gap-3 rounded-field border border-rule bg-canvas p-3 text-sm">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate font-bold">{tx.payee_name || formatTransactionDescription(tx.description)}</p>
                      {tx.is_mandate && <Badge tone="pending" icon="clock">Recurring</Badge>}
                    </div>
                    <p className="text-xs text-muted">{formatIsoDate(tx.date)} · {tx.category}</p>
                  </div>
                  <span className={`shrink-0 font-extrabold tabular-nums ${tx.direction === 'credit' ? 'text-gain' : 'text-ink'}`}>
                    {formatPaise(tx.amount_paise, tx.direction)}
                  </span>
                </li>)}
              </ul>}
          </article>
        </div>
      </div>}

    <Modal open={budgetModalOpen} onClose={() => setBudgetModalOpen(false)} hideActions title="Set category budget" description="Track your monthly spending against a limit.">
      <form onSubmit={e => void handleSaveBudget(e)} noValidate className="mt-5 grid gap-4">
        <SelectField
          label="Category"
          options={spendingCategories.length ? spendingCategories : ['Groceries']}
          value={budgetCategory}
          onChange={e => setBudgetCategory(e.target.value)}
        />
        <TextField
          label="Monthly limit"
          prefix="₹"
          inputMode="decimal"
          placeholder="5000.00"
          value={budgetAmount}
          error={budgetError}
          onChange={e => setBudgetAmount(e.target.value)}
          required
        />
        <div className="mt-2 flex flex-wrap justify-end gap-3">
          <Button onClick={() => setBudgetModalOpen(false)} disabled={savingBudget}>Cancel</Button>
          <Button type="submit" variant="primary" loading={savingBudget}>Save budget</Button>
        </div>
      </form>
    </Modal>

    <Modal
      open={Boolean(deleteTarget)}
      onClose={() => setDeleteTarget(null)}
      title={`Delete ${deleteTarget?.category ?? ''} budget?`}
      description="This removes the monthly limit for this category. Your transactions are not affected."
      confirm={{ label: 'Delete budget', danger: true, onClick: () => void handleDeleteBudget() }}
    />

    {toast && <div aria-live="polite" className="fixed inset-x-4 bottom-24 z-30 ms-auto max-w-sm lg:bottom-4">
      <Notice tone="success" title="Saved" message={toast} onDismiss={() => setToast('')} />
    </div>}
  </section>;
}
