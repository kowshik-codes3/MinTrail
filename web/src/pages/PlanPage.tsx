import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  createDebt,
  deleteDebt,
  fetchDebts,
  fetchMonthlyPlan,
  fetchProfile,
  saveProfile,
  type DebtItem,
  type MonthlyPlan,
  type RiskLevel,
} from '../api/plan';
import { SelectField, Switch, TextField } from '../components/forms';
import { Badge, Button, FeedbackState, Modal, Notice } from '../components/ui';
import { formatPaise, rupeesToPaise } from '../utils/money';

export default function PlanPage() {
  const [plan, setPlan] = useState<MonthlyPlan | null>(null);
  const [debts, setDebts] = useState<DebtItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  // Profile form state
  const [salary, setSalary] = useState('');
  const [suggestedSalary, setSuggestedSalary] = useState<number | null>(null);
  const [dependents, setDependents] = useState('0');
  const [healthIns, setHealthIns] = useState(false);
  const [termIns, setTermIns] = useState(false);
  const [savings, setSavings] = useState('0');
  const [risk, setRisk] = useState<RiskLevel>('medium');
  const [efMonths, setEfMonths] = useState('6');
  const [savingProfile, setSavingProfile] = useState(false);

  // Debt modal state
  const [debtModal, setDebtModal] = useState(false);
  const [debtName, setDebtName] = useState('');
  const [debtBal, setDebtBal] = useState('');
  const [debtRate, setDebtRate] = useState('');
  const [debtEmi, setDebtEmi] = useState('');
  const [debtErr, setDebtErr] = useState('');
  const [savingDebt, setSavingDebt] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<DebtItem | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [prof, debtList, planData] = await Promise.all([
        fetchProfile(),
        fetchDebts(),
        fetchMonthlyPlan(),
      ]);
      setSuggestedSalary(prof.suggested_salary_paise);
      setSalary(prof.monthly_salary_paise !== null ? String(prof.monthly_salary_paise / 100) : '');
      setDependents(String(prof.dependents));
      setHealthIns(prof.has_health_insurance);
      setTermIns(prof.has_term_insurance);
      setSavings(String(prof.current_savings_paise / 100));
      setRisk(prof.risk_level);
      setEfMonths(String(prof.emergency_months));
      setDebts(debtList);
      setPlan(planData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load monthly plan.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleSaveProfile(event: FormEvent) {
    event.preventDefault();
    setSavingProfile(true);
    setError('');
    try {
      const salPaise = salary.trim() ? rupeesToPaise(salary) : null;
      const savPaise = savings.trim() && Number(savings) > 0 ? (rupeesToPaise(savings) ?? 0) : 0;
      await saveProfile({
        monthly_salary_paise: salPaise,
        dependents: Math.max(0, parseInt(dependents, 10) || 0),
        has_health_insurance: healthIns,
        has_term_insurance: termIns,
        current_savings_paise: savPaise,
        risk_level: risk,
        emergency_months: Math.min(24, Math.max(1, parseInt(efMonths, 10) || 6)),
      });
      setToast('Profile saved and monthly plan updated.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save profile.');
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleAddDebt(event: FormEvent) {
    event.preventDefault();
    const bal = rupeesToPaise(debtBal);
    const emi = rupeesToPaise(debtEmi);
    const rateNum = Number(debtRate);
    if (!debtName.trim() || bal === null || emi === null || !Number.isFinite(rateNum) || rateNum < 0) {
      setDebtErr('Enter valid name, balance, interest rate, and EMI.');
      return;
    }
    setSavingDebt(true);
    setDebtErr('');
    try {
      await createDebt({
        name: debtName.trim(),
        balance_paise: bal,
        annual_rate_bps: Math.round(rateNum * 100),
        emi_paise: emi,
      });
      setDebtModal(false);
      setDebtName('');
      setDebtBal('');
      setDebtRate('');
      setDebtEmi('');
      setToast('Debt added.');
      await load();
    } catch (err) {
      setDebtErr(err instanceof Error ? err.message : 'Could not add debt.');
    } finally {
      setSavingDebt(false);
    }
  }

  async function handleDeleteDebt() {
    if (!deleteTarget) return;
    try {
      await deleteDebt(deleteTarget.id);
      setToast(`Deleted "${deleteTarget.name}".`);
      setDeleteTarget(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete debt.');
    }
  }

  return <section className="grid gap-6">
    <div>
      <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Monthly Plan</h1>
      <p className="mt-1 text-sm text-muted">Estimates, not investment advice. Calculated from your profile and transactions.</p>
    </div>

    {error && <Notice tone="danger" title="Error" message={error} onDismiss={() => setError('')} />}

    {loading ? <FeedbackState variant="skeleton" title="Calculating monthly plan" />
      : plan && <div className="motion-enter grid gap-6">
        {plan.shortfall_paise > 0 && <Notice
          tone="danger"
          title="Monthly shortfall detected"
          message={`Your expenses exceed income by ${formatPaise(plan.shortfall_paise)}. No new investments are suggested until the shortfall is closed.`}
        />}

        {/* Plan math summary */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <article className="rounded-panel border border-rule bg-paper p-4 shadow-panel">
            <p className="text-xs font-semibold text-muted uppercase">Monthly salary</p>
            <p className="mt-1 text-2xl font-extrabold tabular-nums">{formatPaise(plan.salary_paise)}</p>
          </article>
          <article className="rounded-panel border border-rule bg-paper p-4 shadow-panel">
            <p className="text-xs font-semibold text-muted uppercase">Commitments & EMIs</p>
            <p className="mt-1 text-2xl font-extrabold tabular-nums">{formatPaise(plan.confirmed_commitments_paise + plan.debt_emis_paise)}</p>
          </article>
          <article className="rounded-panel border border-rule bg-paper p-4 shadow-panel">
            <p className="text-xs font-semibold text-muted uppercase">Avg other spending</p>
            <p className="mt-1 text-2xl font-extrabold tabular-nums">{formatPaise(plan.avg_other_spending_paise)}</p>
          </article>
          <article className="rounded-panel border border-rule bg-paper p-4 shadow-panel">
            <p className="text-xs font-semibold text-muted uppercase">{plan.leftover_paise < 0 ? 'Shortfall' : 'Leftover surplus'}</p>
            <p className={`mt-1 text-2xl font-extrabold tabular-nums ${plan.leftover_paise < 0 ? 'text-danger' : 'text-gain'}`}>
              {formatPaise(Math.abs(plan.leftover_paise))}
            </p>
          </article>
        </div>

        {/* Allocation steps */}
        <article className="grid gap-3 rounded-panel border border-rule bg-paper p-4 shadow-panel sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-extrabold">Recommended priority order</h2>
            <Badge tone="info">{plan.disclaimer}</Badge>
          </div>
          <div className="grid gap-3">
            {plan.allocations.map(item => <div key={`${item.step}-${item.kind}`} className="flex flex-wrap items-start justify-between gap-3 rounded-field border border-rule bg-canvas p-4">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-lilac px-2 py-0.5 text-xs font-bold text-primary">Step {item.step}</span>
                  <p className="text-sm font-bold">{item.title}</p>
                  {item.status === 'done' && <Badge tone="success" icon="check">Done</Badge>}
                  {item.status === 'reminder' && <Badge tone="pending" icon="alert">Reminder</Badge>}
                  {item.status === 'skipped' && <Badge tone="category">Skipped</Badge>}
                </div>
                <p className="mt-1 text-sm text-muted">{item.explanation}</p>
              </div>
              {item.suggested_paise > 0 && <strong className="shrink-0 text-lg font-extrabold tabular-nums text-primary">{formatPaise(item.suggested_paise)}</strong>}
            </div>)}
          </div>
        </article>

        {/* Editable profile */}
        <form onSubmit={e => void handleSaveProfile(e)} className="grid gap-4 rounded-panel border border-rule bg-paper p-4 shadow-panel sm:p-6">
          <h2 className="text-lg font-extrabold">Your profile</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <TextField
              label="Monthly take-home salary"
              prefix="₹"
              inputMode="decimal"
              placeholder={suggestedSalary ? String(suggestedSalary / 100) : '0.00'}
              hint={suggestedSalary ? `Suggested from statements: ${formatPaise(suggestedSalary)}` : 'No Salary credits detected yet.'}
              value={salary}
              onChange={e => setSalary(e.target.value)}
            />
            <TextField
              label="Current emergency savings"
              prefix="₹"
              inputMode="decimal"
              value={savings}
              onChange={e => setSavings(e.target.value)}
            />
            <TextField
              label="Dependents"
              type="number"
              min="0"
              max="20"
              value={dependents}
              onChange={e => setDependents(e.target.value)}
            />
            <TextField
              label="Emergency fund target (months)"
              type="number"
              min="1"
              max="24"
              value={efMonths}
              onChange={e => setEfMonths(e.target.value)}
            />
            <SelectField
              label="Risk level"
              options={['low', 'medium', 'high']}
              value={risk}
              onChange={e => setRisk(e.target.value as RiskLevel)}
            />
          </div>
          <div className="flex flex-wrap gap-6">
            <Switch label="Health insurance" checked={healthIns} onChange={setHealthIns} />
            <Switch label="Term life insurance" checked={termIns} onChange={setTermIns} />
          </div>
          <div>
            <Button type="submit" variant="primary" loading={savingProfile}>Save profile & recalculate</Button>
          </div>
        </form>

        {/* Debts */}
        <article className="grid gap-4 rounded-panel border border-rule bg-paper p-4 shadow-panel sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-extrabold">Debts</h2>
              <p className="mt-0.5 text-xs text-muted">Matching EMI commitments are never double-counted.</p>
            </div>
            <Button variant="secondary" icon="plus" onClick={() => setDebtModal(true)}>Add debt</Button>
          </div>
          {!debts.length ? <FeedbackState variant="empty" title="No debts listed" description="Add loans or credit balances to prioritize high-interest repayment." />
            : <div className="grid gap-2">
              {debts.map(d => <div key={d.id} className="flex flex-wrap items-center justify-between gap-3 rounded-field border border-rule bg-canvas p-3 text-sm">
                <div>
                  <p className="font-bold">{d.name}</p>
                  <p className="text-xs text-muted tabular-nums">
                    Balance {formatPaise(d.balance_paise)} · {(d.annual_rate_bps / 100).toFixed(1)}% p.a. · EMI {formatPaise(d.emi_paise)}/mo
                  </p>
                </div>
                <Button size="small" variant="ghost" onClick={() => setDeleteTarget(d)}>Delete</Button>
              </div>)}
            </div>}
        </article>
      </div>}

    <Modal open={debtModal} onClose={() => setDebtModal(false)} hideActions title="Add debt" description="Track a loan or balance for priority payoff.">
      <form onSubmit={e => void handleAddDebt(e)} noValidate className="mt-5 grid gap-4">
        <TextField label="Debt name" placeholder="e.g. Personal loan" value={debtName} onChange={e => setDebtName(e.target.value)} required />
        <TextField label="Outstanding balance" prefix="₹" inputMode="decimal" value={debtBal} onChange={e => setDebtBal(e.target.value)} required />
        <TextField label="Interest rate (% p.a.)" inputMode="decimal" placeholder="12.5" value={debtRate} onChange={e => setDebtRate(e.target.value)} required />
        <TextField label="Monthly EMI" prefix="₹" inputMode="decimal" value={debtEmi} onChange={e => setDebtEmi(e.target.value)} required />
        {debtErr && <Notice tone="danger" title="Validation error" message={debtErr} />}
        <div className="mt-2 flex flex-wrap justify-end gap-3">
          <Button onClick={() => setDebtModal(false)} disabled={savingDebt}>Cancel</Button>
          <Button type="submit" variant="primary" loading={savingDebt}>Save debt</Button>
        </div>
      </form>
    </Modal>

    <Modal
      open={Boolean(deleteTarget)}
      onClose={() => setDeleteTarget(null)}
      title={`Delete "${deleteTarget?.name ?? ''}"?`}
      description="This removes the debt from your monthly plan."
      confirm={{ label: 'Delete', danger: true, onClick: () => void handleDeleteDebt() }}
    />

    {toast && <div aria-live="polite" className="fixed inset-x-4 bottom-24 z-30 ms-auto max-w-sm lg:bottom-4">
      <Notice tone="success" title="Saved" message={toast} onDismiss={() => setToast('')} />
    </div>}
  </section>;
}
