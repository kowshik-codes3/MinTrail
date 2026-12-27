import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  createCommitment,
  deleteCommitment,
  detectCommitments,
  fetchCommitments,
  updateCommitment,
  type CommitmentFrequency,
  type CommitmentItem,
  type CommitmentsListResponse,
  type CommitmentType,
  type DueState,
} from '../api/commitments';
import { SelectField, TextField } from '../components/forms';
import { Badge, Button, FeedbackState, Modal, Notice } from '../components/ui';
import { formatIsoDate, formatPaise, rupeesToPaise, todayIsoDate } from '../utils/money';

const COMMITMENT_TYPES: CommitmentType[] = ['Subscription', 'EMI', 'Rent', 'Insurance', 'SIP', 'Other'];
const FREQUENCIES: CommitmentFrequency[] = ['weekly', 'monthly', 'quarterly', 'yearly'];

function DueBadge({ state }: { state: DueState }) {
  if (state === 'overdue') return <Badge tone="danger" icon="alert">Overdue</Badge>;
  if (state === 'due_7') return <Badge tone="pending" icon="clock">Due in 7 days</Badge>;
  if (state === 'due_30') return <Badge tone="info" icon="info">Due in 30 days</Badge>;
  if (state === 'no_recent_data') return <Badge tone="category" icon="info">No recent data</Badge>;
  if (state === 'paid') return <Badge tone="success" icon="check">Paid</Badge>;
  return <Badge tone="category" icon="clock">Upcoming</Badge>;
}

export default function CommitmentsPage() {
  const [data, setData] = useState<CommitmentsListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [detecting, setDetecting] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  // Add / edit modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CommitmentItem | null>(null);
  const [name, setName] = useState('');
  const [type, setType] = useState<CommitmentType>('Subscription');
  const [amount, setAmount] = useState('');
  const [frequency, setFrequency] = useState<CommitmentFrequency>('monthly');
  const [nextDue, setNextDue] = useState(todayIsoDate);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<CommitmentItem | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setData(await fetchCommitments());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load commitments.');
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
    setType('Subscription');
    setAmount('');
    setFrequency('monthly');
    setNextDue(todayIsoDate());
    setFormError('');
    setModalOpen(true);
  }

  function openEdit(item: CommitmentItem) {
    setEditing(item);
    setName(item.name);
    setType(item.type);
    setAmount(String(item.amount_paise / 100));
    setFrequency(item.frequency);
    setNextDue(item.next_due_date);
    setFormError('');
    setModalOpen(true);
  }

  async function handleDetect() {
    setDetecting(true);
    setError('');
    try {
      const res = await detectCommitments();
      setToast(
        res.added_count > 0
          ? `Found ${res.added_count} new recurring suggestion${res.added_count === 1 ? '' : 's'}.`
          : 'No new recurring commitments found.',
      );
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not run detection.');
    } finally {
      setDetecting(false);
    }
  }

  async function handleSave(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) {
      setFormError('Enter a name.');
      return;
    }
    const paise = rupeesToPaise(amount);
    if (paise === null) {
      setFormError('Enter an amount above 0 with at most 2 decimals.');
      return;
    }
    if (!nextDue) {
      setFormError('Choose a due date.');
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      if (editing) {
        await updateCommitment(editing.id, {
          name: name.trim(),
          type,
          amount_paise: paise,
          frequency,
          next_due_date: nextDue,
        });
        setToast(`Updated "${name.trim()}".`);
      } else {
        await createCommitment({
          name: name.trim(),
          type,
          amount_paise: paise,
          frequency,
          next_due_date: nextDue,
        });
        setToast(`Added "${name.trim()}".`);
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save commitment.');
    } finally {
      setSaving(false);
    }
  }

  async function handleStatus(item: CommitmentItem, status: 'confirmed' | 'dismissed' | 'ended') {
    setError('');
    try {
      await updateCommitment(item.id, { status });
      setToast(`${status === 'confirmed' ? 'Confirmed' : status === 'dismissed' ? 'Dismissed' : 'Ended'} "${item.name}".`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update commitment.');
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    try {
      await deleteCommitment(deleteTarget.id);
      setToast(`Deleted "${deleteTarget.name}".`);
      setDeleteTarget(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete commitment.');
    }
  }

  const suggested = (data?.items ?? []).filter(i => i.status === 'suggested');
  const confirmed = (data?.items ?? []).filter(i => i.status === 'confirmed' || i.status === 'ended');

  return <section className="grid gap-6">
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Commitments</h1>
        <p className="mt-1 text-sm text-muted">Recurring bills, EMIs, subscriptions, and SIP reminders.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" loading={detecting} onClick={() => void handleDetect()}>Detect recurring</Button>
        <Button variant="primary" icon="plus" onClick={openAdd}>Add commitment</Button>
      </div>
    </div>

    {error && <Notice tone="danger" title="Error" message={error} onDismiss={() => setError('')} />}

    {data?.insufficient_history && <Notice
      tone="info"
      title="Limited statement history"
      message="Upload more than a month of statements for better recurring detection. Only mandates are suggested for now."
    />}

    {loading ? <FeedbackState variant="skeleton" title="Loading commitments" />
      : data && <div className="motion-enter grid gap-6">
        {/* Totals */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <article className="rounded-panel border border-rule bg-paper p-4 shadow-panel">
            <p className="text-xs font-semibold text-muted uppercase">Monthly spending</p>
            <p className="mt-1 text-2xl font-extrabold tabular-nums">{formatPaise(data.monthly_spending_paise)}</p>
          </article>
          <article className="rounded-panel border border-rule bg-paper p-4 shadow-panel">
            <p className="text-xs font-semibold text-muted uppercase">Yearly spending</p>
            <p className="mt-1 text-2xl font-extrabold tabular-nums">{formatPaise(data.yearly_spending_paise)}</p>
          </article>
          <article className="rounded-panel border border-rule bg-paper p-4 shadow-panel">
            <p className="text-xs font-semibold text-muted uppercase">Monthly SIP (investment)</p>
            <p className="mt-1 text-2xl font-extrabold tabular-nums text-primary">{formatPaise(data.monthly_sip_paise)}</p>
          </article>
          <article className="rounded-panel border border-rule bg-paper p-4 shadow-panel">
            <p className="text-xs font-semibold text-muted uppercase">Reminders</p>
            <p className="mt-1 text-sm font-bold text-ink">
              {data.overdue_count} overdue · {data.due_7_count} due in 7d · {data.due_30_count} in 30d
            </p>
          </article>
        </div>

        {/* Suggested */}
        {suggested.length > 0 && <div className="grid gap-3">
          <h2 className="text-lg font-extrabold">Suggested ({suggested.length})</h2>
          <div className="grid gap-3">
            {suggested.map(item => <article key={item.id} className="grid gap-3 rounded-panel border border-rule bg-paper p-4 shadow-panel sm:grid-cols-[1fr_auto] sm:items-center">
              <div className="grid gap-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-bold">{item.name}</p>
                  <Badge tone="category">{item.type}</Badge>
                  {item.confidence === 'possible' && <Badge tone="pending" icon="info">Possible</Badge>}
                </div>
                <p className="text-xs text-muted">
                  <strong className="text-ink tabular-nums">{formatPaise(item.amount_paise)}</strong> · {item.frequency} · Next due {formatIsoDate(item.next_due_date)}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button size="small" variant="primary" onClick={() => void handleStatus(item, 'confirmed')}>Confirm</Button>
                <Button size="small" variant="secondary" onClick={() => openEdit(item)}>Edit</Button>
                <Button size="small" variant="ghost" onClick={() => void handleStatus(item, 'dismissed')}>Dismiss</Button>
              </div>
            </article>)}
          </div>
        </div>}

        {/* Confirmed */}
        <div className="grid gap-3">
          <h2 className="text-lg font-extrabold">Active commitments ({confirmed.length})</h2>
          {!confirmed.length ? <FeedbackState
            variant="empty"
            title="No confirmed commitments yet"
            description="Confirm a suggested recurring item, click Detect recurring, or add one manually."
          />
            : <div className="grid gap-3">
              {confirmed.map(item => <article key={item.id} className="grid gap-3 rounded-panel border border-rule bg-paper p-4 shadow-panel sm:grid-cols-[1fr_auto] sm:items-center">
                <div className="grid gap-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-bold">{item.name}</p>
                    <Badge tone="category">{item.type}</Badge>
                    <DueBadge state={item.due_state} />
                    {item.status === 'ended' && <Badge tone="info">Ended</Badge>}
                  </div>
                  <p className="text-xs text-muted">
                    <strong className="text-ink tabular-nums">{formatPaise(item.amount_paise)}</strong> · {item.frequency} · Due {formatIsoDate(item.next_due_date)} · Yearly {formatPaise(item.yearly_equivalent_paise)}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="small" variant="secondary" onClick={() => openEdit(item)}>Edit</Button>
                  {item.status !== 'ended' && <Button size="small" variant="ghost" onClick={() => void handleStatus(item, 'ended')}>End</Button>}
                  <Button size="small" variant="ghost" onClick={() => setDeleteTarget(item)}>Delete</Button>
                </div>
              </article>)}
            </div>}
        </div>
      </div>}

    <Modal
      open={modalOpen}
      onClose={() => setModalOpen(false)}
      hideActions
      title={editing ? 'Edit commitment' : 'Add commitment'}
      description="SIPs count as investments and are kept separate from spending totals."
    >
      <form onSubmit={e => void handleSave(e)} noValidate className="mt-5 grid gap-4">
        <TextField label="Name" placeholder="e.g. Broadband bill" value={name} onChange={e => setName(e.target.value)} required />
        <SelectField label="Type" options={COMMITMENT_TYPES} value={type} onChange={e => setType(e.target.value as CommitmentType)} />
        <TextField label="Amount" prefix="₹" inputMode="decimal" placeholder="499.00" value={amount} onChange={e => setAmount(e.target.value)} required />
        <SelectField label="Frequency" options={FREQUENCIES} value={frequency} onChange={e => setFrequency(e.target.value as CommitmentFrequency)} />
        <TextField label="Next due date" type="date" value={nextDue} onChange={e => setNextDue(e.target.value)} required />
        {formError && <Notice tone="danger" title="Validation error" message={formError} />}
        <div className="mt-2 flex flex-wrap justify-end gap-3">
          <Button onClick={() => setModalOpen(false)} disabled={saving}>Cancel</Button>
          <Button type="submit" variant="primary" loading={saving}>Save</Button>
        </div>
      </form>
    </Modal>

    <Modal
      open={Boolean(deleteTarget)}
      onClose={() => setDeleteTarget(null)}
      title={`Delete "${deleteTarget?.name ?? ''}"?`}
      description="This removes the recurring commitment tracker. Your transactions are not affected."
      confirm={{ label: 'Delete', danger: true, onClick: () => void handleDelete() }}
    />

    {toast && <div aria-live="polite" className="fixed inset-x-4 bottom-24 z-30 ms-auto max-w-sm lg:bottom-4">
      <Notice tone="success" title="Commitments" message={toast} onDismiss={() => setToast('')} />
    </div>}
  </section>;
}
