import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { createGoal, deleteGoal, fetchGoals, updateGoal, type GoalItem } from '../api/goals';
import {
  createHolding,
  deleteHolding,
  fetchHoldings,
  importCasPdf,
  linkHoldingToGoal,
  type HoldingItem,
  type HoldingType,
} from '../api/holdings';
import { ProgressBar } from '../components/finance';
import { SelectField, TextField } from '../components/forms';
import { Badge, Button, FeedbackState, Modal, Notice } from '../components/ui';
import { formatIsoDate, formatPaise, rupeesToPaise } from '../utils/money';

const PRIORITY_LABELS = ['High (1)', 'Medium (2)', 'Low (3)'] as const;
const HOLDING_TYPES: HoldingType[] = ['FD', 'PF', 'Gold', 'MF', 'Stock', 'Other'];

export default function GoalsPage() {
  const [goals, setGoals] = useState<GoalItem[]>([]);
  const [holdings, setHoldings] = useState<HoldingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  // Manual holding modal
  const [holdingModal, setHoldingModal] = useState(false);
  const [hName, setHName] = useState('');
  const [hType, setHType] = useState<HoldingType>('FD');
  const [hValue, setHValue] = useState('');
  const [hErr, setHErr] = useState('');
  const [savingHolding, setSavingHolding] = useState(false);

  // CAS import modal
  const [casModal, setCasModal] = useState(false);
  const [casFile, setCasFile] = useState<File | null>(null);
  const [casPassword, setCasPassword] = useState('');
  const [casErr, setCasErr] = useState('');
  const [importingCas, setImportingCas] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<GoalItem | null>(null);
  const [name, setName] = useState('');
  const [target, setTarget] = useState('');
  const [targetDate, setTargetDate] = useState('2030-12-31');
  const [priority, setPriority] = useState('2');
  const [saved, setSaved] = useState('0');
  const [inflation, setInflation] = useState('6');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<GoalItem | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [gData, hData] = await Promise.all([fetchGoals(), fetchHoldings()]);
      setGoals(gData);
      setHoldings(hData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load goals.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function openAdd() {
    setEditing(null);
    setName('');
    setTarget('');
    setTargetDate('2030-12-31');
    setPriority('2');
    setSaved('0');
    setInflation('6');
    setFormError('');
    setModalOpen(true);
  }

  function openEdit(g: GoalItem) {
    setEditing(g);
    setName(g.name);
    setTarget(String(g.target_paise / 100));
    setTargetDate(g.target_date);
    setPriority(String(g.priority));
    setSaved(String(g.saved_paise / 100));
    setInflation(String(g.inflation_bps / 100));
    setFormError('');
    setModalOpen(true);
  }

  async function handleSave(event: FormEvent) {
    event.preventDefault();
    const tPaise = rupeesToPaise(target);
    const sPaise = saved.trim() && Number(saved) > 0 ? (rupeesToPaise(saved) ?? 0) : 0;
    const infNum = Number(inflation);
    if (!name.trim() || tPaise === null || !targetDate || !Number.isFinite(infNum) || infNum < 0) {
      setFormError('Enter valid name, target amount, date, and inflation rate.');
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      const payload = {
        name: name.trim(),
        target_paise: tPaise,
        target_date: targetDate,
        priority: parseInt(priority, 10) || 2,
        saved_paise: sPaise,
        inflation_bps: Math.round(infNum * 100),
      };
      if (editing) {
        await updateGoal(editing.id, payload);
        setToast(`Updated "${name.trim()}".`);
      } else {
        await createGoal(payload);
        setToast(`Added goal "${name.trim()}".`);
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save goal.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    try {
      await deleteGoal(deleteTarget.id);
      setToast(`Deleted "${deleteTarget.name}".`);
      setDeleteTarget(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete goal.');
    }
  }

  async function handleSaveHolding(event: FormEvent) {
    event.preventDefault();
    const valPaise = rupeesToPaise(hValue);
    if (!hName.trim() || valPaise === null) {
      setHErr('Enter a valid name and value above 0.');
      return;
    }
    setSavingHolding(true);
    setHErr('');
    try {
      await createHolding({ name: hName.trim(), holding_type: hType, value_paise: valPaise });
      setHoldingModal(false);
      setHName('');
      setHValue('');
      setToast('Holding added.');
      await load();
    } catch (err) {
      setHErr(err instanceof Error ? err.message : 'Could not add holding.');
    } finally {
      setSavingHolding(false);
    }
  }

  async function handleCasImport(event: FormEvent) {
    event.preventDefault();
    if (!casFile || !casPassword) {
      setCasErr('Choose a CAS PDF file and enter its password.');
      return;
    }
    setImportingCas(true);
    setCasErr('');
    try {
      const res = await importCasPdf(casFile, casPassword);
      setCasPassword('');
      setCasFile(null);
      setCasModal(false);
      setToast(`Imported ${res.imported} holding${res.imported === 1 ? '' : 's'} (${formatPaise(res.total_value_paise)}).`);
      await load();
    } catch (err) {
      setCasErr(err instanceof Error ? err.message : 'Could not import CAS PDF.');
    } finally {
      setImportingCas(false);
    }
  }

  async function handleLinkHolding(holdingId: number, selectedLabel: string) {
    const targetGoal = goals.find(g => g.name === selectedLabel);
    try {
      await linkHoldingToGoal(holdingId, targetGoal ? targetGoal.id : null);
      setToast(targetGoal ? `Linked holding to "${targetGoal.name}".` : 'Unlinked holding.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not link holding.');
    }
  }

  async function handleDeleteHolding(id: number) {
    try {
      await deleteHolding(id);
      setToast('Holding deleted.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete holding.');
    }
  }

  return <section className="grid gap-6">
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Goals</h1>
        <p className="mt-1 text-sm text-muted">Estimates, not investment advice. Projections show low, expected, and high date ranges.</p>
      </div>
      <Button variant="primary" icon="plus" onClick={openAdd}>Add goal</Button>
    </div>

    {error && <Notice tone="danger" title="Error" message={error} onDismiss={() => setError('')} />}

    {loading ? <FeedbackState variant="skeleton" title="Loading goals" />
      : !goals.length ? <div className="motion-enter rounded-panel border border-rule bg-paper p-6 shadow-panel">
        <FeedbackState
          variant="empty"
          title="No goals yet"
          description="Add a financial goal to see your suggested asset mix and completion date range."
          action={{ label: 'Add your first goal', onClick: openAdd }}
        />
      </div>
      : <div className="motion-enter grid gap-4 lg:grid-cols-2">
        {goals.map(g => <article key={g.id} className="grid gap-4 rounded-panel border border-rule bg-paper p-4 shadow-panel sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-extrabold">{g.name}</h2>
                <Badge tone="category">Priority {g.priority}</Badge>
                {g.is_past_target_date && <Badge tone="danger" icon="alert">Past date</Badge>}
              </div>
              <p className="mt-1 text-xs text-muted">Target date: {formatIsoDate(g.target_date)} · Inflation {(g.inflation_bps / 100).toFixed(1)}%/yr</p>
            </div>
            <div className="flex gap-1">
              <Button size="small" variant="ghost" onClick={() => openEdit(g)}>Edit</Button>
              <Button size="small" variant="ghost" onClick={() => setDeleteTarget(g)}>Delete</Button>
            </div>
          </div>

          <ProgressBar value={g.progress_percent} label="Saved" status="normal" />

          <div className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <p className="text-xs text-muted">Total saved</p>
              <p className="font-extrabold tabular-nums">{formatPaise(g.total_saved_paise)}</p>
            </div>
            <div>
              <p className="text-xs text-muted">Inflation-adjusted target</p>
              <p className="font-extrabold tabular-nums">{formatPaise(g.inflation_adjusted_target_paise)}</p>
            </div>
            <div>
              <p className="text-xs text-muted">Monthly needed</p>
              <p className="font-extrabold tabular-nums text-primary">{formatPaise(g.monthly_needed_paise)}/mo</p>
            </div>
            <div>
              <p className="text-xs text-muted">Est. date range</p>
              <p className="text-xs font-semibold">
                {g.high_date ? formatIsoDate(g.high_date) : '—'} – {g.low_date ? formatIsoDate(g.low_date) : '—'}
              </p>
            </div>
          </div>

          {/* Allocation split */}
          <div className="grid gap-2 rounded-field border border-rule bg-canvas p-3">
            <p className="text-xs font-bold text-ink">Suggested asset mix</p>
            <div className="flex flex-wrap gap-3 text-xs font-semibold tabular-nums">
              <span>Equity: {g.allocation.equity}%</span>
              <span>Debt/Bonds: {g.allocation.debt}%</span>
              <span>Gold: {g.allocation.gold}%</span>
            </div>
            <p className="text-xs text-muted">{g.explanation}</p>
          </div>
        </article>)}
      </div>}

    {/* Holdings & CAS Import */}
    <article className="grid gap-4 rounded-panel border border-rule bg-paper p-4 shadow-panel sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold">Holdings & investments</h2>
          <p className="mt-0.5 text-xs text-muted">Import CAMS/KFintech/NSDL/CDSL CAS PDFs or add FD, PF, and Gold manually. Link each holding to a goal.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" icon="upload" onClick={() => setCasModal(true)}>Import CAS PDF</Button>
          <Button variant="secondary" icon="plus" onClick={() => setHoldingModal(true)}>Add holding</Button>
        </div>
      </div>

      {!holdings.length ? <FeedbackState variant="empty" title="No holdings added" description="Import a CAS PDF or add FD, PF, or Gold entries to track progress toward your goals." />
        : <div className="grid gap-2">
          {holdings.map(h => <div key={h.id} className="flex flex-wrap items-center justify-between gap-3 rounded-field border border-rule bg-canvas p-3 text-sm">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-bold">{h.name}</p>
                <Badge tone="category">{h.holding_type}</Badge>
                <Badge tone={h.source === 'cas' ? 'info' : 'success'}>{h.source.toUpperCase()}</Badge>
              </div>
              <p className="mt-0.5 text-xs text-muted">As of {formatIsoDate(h.as_of_date)}</p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <strong className="font-extrabold tabular-nums">{formatPaise(h.value_paise)}</strong>
              <div className="w-44">
                <SelectField
                  label="Link to goal"
                  options={['Unlinked', ...goals.map(g => g.name)]}
                  value={goals.find(g => g.id === h.goal_id)?.name ?? 'Unlinked'}
                  onChange={e => void handleLinkHolding(h.id, e.target.value)}
                />
              </div>
              <Button size="small" variant="ghost" onClick={() => void handleDeleteHolding(h.id)}>Delete</Button>
            </div>
          </div>)}
        </div>}
    </article>

    <Modal open={holdingModal} onClose={() => setHoldingModal(false)} hideActions title="Add holding" description="Track FD, PF, gold, or other investments manually.">
      <form onSubmit={e => void handleSaveHolding(e)} noValidate className="mt-5 grid gap-4">
        <TextField label="Holding name" placeholder="e.g. SBI Fixed Deposit" value={hName} onChange={e => setHName(e.target.value)} required />
        <SelectField label="Type" options={HOLDING_TYPES} value={hType} onChange={e => setHType(e.target.value as HoldingType)} />
        <TextField label="Current value" prefix="₹" inputMode="decimal" value={hValue} onChange={e => setHValue(e.target.value)} required />
        {hErr && <Notice tone="danger" title="Validation error" message={hErr} />}
        <div className="mt-2 flex flex-wrap justify-end gap-3">
          <Button onClick={() => setHoldingModal(false)} disabled={savingHolding}>Cancel</Button>
          <Button type="submit" variant="primary" loading={savingHolding}>Save holding</Button>
        </div>
      </form>
    </Modal>

    <Modal open={casModal} onClose={() => { setCasModal(false); setCasPassword(''); setCasErr(''); }} hideActions title="Import CAS PDF" description="CAMS, KFintech, NSDL, or CDSL. Your password is never stored or logged, the PDF is deleted immediately after parsing, and only holdings and values are saved.">
      <form onSubmit={e => void handleCasImport(e)} noValidate className="mt-5 grid gap-4">
        <div className="grid gap-2">
          <label htmlFor="cas-file" className="text-sm font-bold">CAS PDF file</label>
          <input
            id="cas-file"
            type="file"
            accept=".pdf"
            onChange={e => setCasFile(e.target.files?.[0] ?? null)}
            className="min-h-11 rounded-field border border-control bg-canvas px-3 py-2 text-sm"
          />
        </div>
        <TextField
          label="PDF password"
          type="password"
          autoComplete="off"
          placeholder="Never stored or logged"
          value={casPassword}
          onChange={e => setCasPassword(e.target.value)}
          required
        />
        {casErr && <Notice tone="danger" title="Import failed" message={casErr} />}
        <div className="mt-2 flex flex-wrap justify-end gap-3">
          <Button onClick={() => { setCasModal(false); setCasPassword(''); }} disabled={importingCas}>Cancel</Button>
          <Button type="submit" variant="primary" loading={importingCas}>Import holdings</Button>
        </div>
      </form>
    </Modal>

    <Modal open={modalOpen} onClose={() => setModalOpen(false)} hideActions title={editing ? 'Edit goal' : 'Add goal'} description="Estimates, not investment advice.">
      <form onSubmit={e => void handleSave(e)} noValidate className="mt-5 grid gap-4">
        <TextField label="Goal name" placeholder="e.g. Home down payment" value={name} onChange={e => setName(e.target.value)} required />
        <TextField label="Target amount (today’s value)" prefix="₹" inputMode="decimal" value={target} onChange={e => setTarget(e.target.value)} required />
        <TextField label="Target date" type="date" value={targetDate} onChange={e => setTargetDate(e.target.value)} required />
        <SelectField
          label="Priority"
          options={PRIORITY_LABELS}
          value={PRIORITY_LABELS[Math.min(2, Math.max(0, (parseInt(priority, 10) || 2) - 1))]}
          onChange={e => setPriority(String(PRIORITY_LABELS.indexOf(e.target.value as typeof PRIORITY_LABELS[number]) + 1))}
        />
        <TextField label="Already saved" prefix="₹" inputMode="decimal" value={saved} onChange={e => setSaved(e.target.value)} />
        <TextField label="Inflation assumption (% p.a.)" inputMode="decimal" value={inflation} onChange={e => setInflation(e.target.value)} />
        {formError && <Notice tone="danger" title="Validation error" message={formError} />}
        <div className="mt-2 flex flex-wrap justify-end gap-3">
          <Button onClick={() => setModalOpen(false)} disabled={saving}>Cancel</Button>
          <Button type="submit" variant="primary" loading={saving}>Save goal</Button>
        </div>
      </form>
    </Modal>

    <Modal
      open={Boolean(deleteTarget)}
      onClose={() => setDeleteTarget(null)}
      title={`Delete "${deleteTarget?.name ?? ''}"?`}
      description="This removes the goal tracker. Linked holdings will be unlinked, not deleted."
      confirm={{ label: 'Delete', danger: true, onClick: () => void handleDelete() }}
    />

    {toast && <div aria-live="polite" className="fixed inset-x-4 bottom-24 z-30 ms-auto max-w-sm lg:bottom-4">
      <Notice tone="success" title="Goals" message={toast} onDismiss={() => setToast('')} />
    </div>}
  </section>;
}
