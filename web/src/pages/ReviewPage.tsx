import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  applyReviewCategory,
  createCategory,
  fetchCategories,
  fetchReviewGroups,
  recategoriseAll,
  undoReviewCategory,
  type CategoryItem,
  type ReviewApplyResponse,
  type ReviewGroup,
} from '../api/review';
import { CategoryChip } from '../components/finance';
import { SelectField, Switch, TextField } from '../components/forms';
import { Badge, Button, FeedbackState, Icon, Modal, Notice } from '../components/ui';
import { CATEGORY_COLORS } from '../types/transaction';
import { formatPaise } from '../utils/money';

function groupId(g: Pick<ReviewGroup, 'payee_key' | 'direction'>): string {
  return `${g.payee_key}::${g.direction}`;
}

export default function ReviewPage() {
  const [groups, setGroups] = useState<ReviewGroup[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkCategory, setBulkCategory] = useState('Other');
  const [applying, setApplying] = useState(false);
  const [recatBusy, setRecatBusy] = useState(false);
  const [undoData, setUndoData] = useState<ReviewApplyResponse | null>(null);
  const [toast, setToast] = useState('');
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatSpending, setNewCatSpending] = useState(false);
  const [newCatError, setNewCatError] = useState('');
  const [creatingCat, setCreatingCat] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [gData, cData] = await Promise.all([fetchReviewGroups(), fetchCategories()]);
      setGroups(gData);
      setCategories(cData);
      setSelected(new Set());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load uncategorised groups.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const assignableCategories = categories.filter(c => c.name !== 'Uncategorised').map(c => c.name);

  function toggleSelect(id: string) {
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAll() {
    if (selected.size === groups.length) {
      setSelected(new Set());
    } else {
      setSelected(new Set(groups.map(groupId)));
    }
  }

  async function applyToGroups(target: ReviewGroup[], category: string) {
    if (!target.length || !category) return;
    setApplying(true);
    setError('');
    try {
      const res = await applyReviewCategory(
        target.map(g => ({ payee_key: g.payee_key, direction: g.direction })),
        category,
      );
      setUndoData(res);
      setToast(`Labelled ${res.updated_count} transaction${res.updated_count === 1 ? '' : 's'} as "${res.category}".`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not apply category.');
    } finally {
      setApplying(false);
    }
  }

  async function handleUndo() {
    if (!undoData) return;
    setApplying(true);
    setError('');
    try {
      const res = await undoReviewCategory(undoData.tx_snapshots, undoData.label_snapshots);
      setUndoData(null);
      setToast(`Undid change (${res.restored_count} restored).`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not undo change.');
    } finally {
      setApplying(false);
    }
  }

  async function handleRecategorise() {
    setRecatBusy(true);
    setError('');
    try {
      const res = await recategoriseAll();
      setUndoData(null);
      setToast(
        `Re-run done: ${res.before_categorised} → ${res.after_categorised} categorised (${res.distinct_uncategorised_payees} payees left).`,
      );
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not re-run categorisation.');
    } finally {
      setRecatBusy(false);
    }
  }

  async function handleCreateCategory(event: FormEvent) {
    event.preventDefault();
    const trimmed = newCatName.trim();
    if (!trimmed) {
      setNewCatError('Enter a category name.');
      return;
    }
    setCreatingCat(true);
    setNewCatError('');
    try {
      const created = await createCategory(trimmed, newCatSpending);
      setCategories(prev => (prev.some(c => c.id === created.id) ? prev : [...prev, created]));
      setBulkCategory(created.name);
      setCatModalOpen(false);
      setNewCatName('');
      setNewCatSpending(false);
      setToast(`Created category "${created.name}".`);
    } catch (err) {
      setNewCatError(err instanceof Error ? err.message : 'Could not create category.');
    } finally {
      setCreatingCat(false);
    }
  }

  const totalUncatTx = groups.reduce((acc, g) => acc + g.count, 0);
  const selectedGroups = groups.filter(g => selected.has(groupId(g)));

  return <section className="grid gap-6">
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Review uncategorised</h1>
        <p className="mt-1 text-sm text-muted">
          {loading ? 'Loading groups…' : `${groups.length} distinct payee${groups.length === 1 ? '' : 's'} · ${totalUncatTx} transaction${totalUncatTx === 1 ? '' : 's'} left`}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" icon="plus" onClick={() => setCatModalOpen(true)}>New category</Button>
        <Button variant="secondary" loading={recatBusy} onClick={() => void handleRecategorise()}>Re-run categorisation</Button>
      </div>
    </div>

    {error && <Notice tone="danger" title="Review error" message={error} onDismiss={() => setError('')} />}

    {selectedGroups.length > 0 && <div className="motion-enter flex flex-wrap items-end justify-between gap-3 rounded-panel border border-control bg-lilac p-4 shadow-panel">
      <p className="text-sm font-bold text-ink">
        {selectedGroups.length} payee group{selectedGroups.length === 1 ? '' : 's'} selected
      </p>
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-48">
          <SelectField
            label="Apply category"
            options={assignableCategories.length ? assignableCategories : ['Other']}
            value={bulkCategory}
            onChange={e => setBulkCategory(e.target.value)}
          />
        </div>
        <Button
          variant="primary"
          loading={applying}
          onClick={() => void applyToGroups(selectedGroups, bulkCategory)}
        >
          Apply to selected
        </Button>
      </div>
    </div>}

    {loading ? <FeedbackState variant="skeleton" title="Loading uncategorised payees" />
      : error && !groups.length ? <FeedbackState variant="error" title="Couldn’t load review queue" description={error} action={{ label: 'Retry', onClick: () => void load() }} />
      : !groups.length ? <FeedbackState variant="empty" title="All caught up!" description="Every transaction has a category. You can still re-run rules anytime." />
      : <div className="grid gap-3">
        <div className="flex items-center gap-3 px-2">
          <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold">
            <input
              type="checkbox"
              checked={selected.size === groups.length && groups.length > 0}
              onChange={toggleAll}
              className="size-4 accent-primary"
            />
            Select all ({groups.length})
          </label>
        </div>

        <div className="grid gap-3" role="list" aria-label="Uncategorised payee groups">
          {groups.map(group => {
            const id = groupId(group);
            const isChecked = selected.has(id);
            return <article
              key={id}
              role="listitem"
              className={`grid gap-3 rounded-panel border bg-paper p-4 shadow-panel sm:grid-cols-[auto_1fr_auto] sm:items-center ${isChecked ? 'border-primary' : 'border-rule'}`}
            >
              <label className="flex min-h-11 cursor-pointer items-center">
                <input
                  type="checkbox"
                  aria-label={`Select ${group.payee_name} (${group.direction})`}
                  checked={isChecked}
                  onChange={() => toggleSelect(id)}
                  className="size-4 accent-primary"
                />
              </label>

              <div className="grid min-w-0 gap-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-bold break-words">{group.payee_name}</p>
                  {group.upi_type === 'P2M' && <Badge tone="info" icon="wallet">Merchant</Badge>}
                  {group.upi_type === 'P2A' && <Badge tone="category" icon="info">Account</Badge>}
                  {group.is_mandate && <Badge tone="pending" icon="clock">Recurring</Badge>}
                </div>
                <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
                  <span className="font-semibold text-ink">{group.count} txn{group.count === 1 ? '' : 's'}</span>
                  <span>
                    {group.direction === 'credit' ? 'Credit ' : 'Debit '}
                    <strong className={`tabular-nums ${group.direction === 'credit' ? 'text-gain' : 'text-ink'}`}>
                      {formatPaise(group.total_paise, group.direction)}
                    </strong>
                  </span>
                </div>
              </div>

              <div className="relative flex w-fit items-center gap-2">
                <CategoryChip label="" color={CATEGORY_COLORS['Uncategorised'] ?? 7} />
                <select
                  aria-label={`Assign category for ${group.payee_name}`}
                  value="Uncategorised"
                  disabled={applying}
                  onChange={e => {
                    if (e.target.value !== 'Uncategorised') {
                      void applyToGroups([group], e.target.value);
                    }
                  }}
                  className="min-h-11 appearance-none rounded-field border border-control bg-canvas ps-3 pe-8 text-sm font-semibold disabled:cursor-not-allowed disabled:border-rule disabled:bg-soft disabled:text-muted"
                >
                  <option value="Uncategorised">Choose category…</option>
                  {assignableCategories.map(cat => <option key={cat} value={cat}>{cat}</option>)}
                </select>
                <Icon name="chevron" className="pointer-events-none absolute inset-e-2.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
              </div>
            </article>;
          })}
        </div>
      </div>}

    <Modal
      open={catModalOpen}
      onClose={() => { setCatModalOpen(false); setNewCatError(''); }}
      hideActions
      title="New category"
      description="Create a custom category for your transactions and future imports."
    >
      <form onSubmit={e => void handleCreateCategory(e)} noValidate className="mt-5 grid gap-4">
        <TextField
          label="Category name"
          placeholder="e.g. Transfer, Person, Family"
          value={newCatName}
          error={newCatError}
          onChange={e => setNewCatName(e.target.value)}
          required
        />
        <Switch
          label="Counts as spending"
          checked={newCatSpending}
          onChange={setNewCatSpending}
          hint="Turn off for transfers, investments, or reimbursements."
        />
        <div className="mt-2 flex flex-wrap justify-end gap-3">
          <Button onClick={() => setCatModalOpen(false)} disabled={creatingCat}>Cancel</Button>
          <Button type="submit" variant="primary" loading={creatingCat}>Create category</Button>
        </div>
      </form>
    </Modal>

    {toast && <div aria-live="polite" className="fixed inset-x-4 bottom-24 z-30 ms-auto flex max-w-md flex-col gap-2 lg:bottom-4">
      <Notice tone="success" title="Updated" message={toast} onDismiss={() => { setToast(''); setUndoData(null); }} />
      {undoData && <div className="flex justify-end">
        <Button size="small" variant="secondary" loading={applying} onClick={() => void handleUndo()}>Undo</Button>
      </div>}
    </div>}
  </section>;
}
