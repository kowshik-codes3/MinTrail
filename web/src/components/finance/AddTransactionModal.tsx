import { useEffect, useState, type FormEvent } from 'react';
import { Button, Modal, Notice } from '../ui';
import { ChoiceField, SelectField, TextField } from '../forms';
import { TRANSACTION_CATEGORIES, type NewTransactionInput, type TransactionDirection } from '../../types/transaction';
import { formatIsoDate, rupeesToPaise, todayIsoDate } from '../../utils/money';

type AddTransactionModalProps = {
  open: boolean;
  onClose: () => void;
  onSave: (input: NewTransactionInput) => Promise<void>;
};

type FormErrors = Partial<Record<'date' | 'amount' | 'direction' | 'description' | 'category', string>>;

export default function AddTransactionModal({ open, onClose, onSave }: AddTransactionModalProps) {
  const [date, setDate] = useState(todayIsoDate);
  const [amount, setAmount] = useState('');
  const [direction, setDirection] = useState<TransactionDirection>('debit');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<string>('Groceries');
  const [errors, setErrors] = useState<FormErrors>({});
  const [submitError, setSubmitError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setDate(todayIsoDate());
    setAmount('');
    setDirection('debit');
    setDescription('');
    setCategory('Groceries');
    setErrors({});
    setSubmitError('');
    setSaving(false);
  }, [open]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const today = todayIsoDate();
    const nextErrors: FormErrors = {};

    if (!date) {
      nextErrors.date = 'Choose a transaction date.';
    } else if (date > today) {
      nextErrors.date = 'Future dates are not allowed.';
    }

    const amountPaise = rupeesToPaise(amount);
    if (!amount.trim()) {
      nextErrors.amount = 'Enter an amount.';
    } else if (amountPaise === null) {
      nextErrors.amount = 'Enter an amount above 0 with at most 2 decimals.';
    }

    if (direction !== 'debit' && direction !== 'credit') {
      nextErrors.direction = 'Choose debit or credit.';
    }

    if (!description.trim()) {
      nextErrors.description = 'Enter a description.';
    }

    if (!category.trim()) {
      nextErrors.category = 'Choose a category.';
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0 || amountPaise === null) return;

    setSaving(true);
    setSubmitError('');
    try {
      await onSave({
        date,
        amountPaise,
        direction,
        description: description.trim(),
        category,
      });
      onClose();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Could not save transaction. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  return <Modal open={open} onClose={onClose} hideActions title="Add transaction" description="Record a new debit or credit entry.">
    <form onSubmit={handleSubmit} noValidate className="mt-5 grid gap-4">
      {submitError && <Notice tone="danger" title="Save failed" message={submitError} onDismiss={() => setSubmitError('')} />}
      <TextField
        label="Date"
        type="date"
        max={todayIsoDate()}
        value={date}
        hint={date ? formatIsoDate(date) : undefined}
        error={errors.date}
        onChange={event => setDate(event.target.value)}
        required
      />
      <TextField
        label="Amount"
        prefix="₹"
        inputMode="decimal"
        placeholder="0.00"
        value={amount}
        error={errors.amount}
        onChange={event => setAmount(event.target.value)}
        required
      />
      <ChoiceField
        kind="radio"
        label="Type"
        options={['Debit', 'Credit']}
        selected={[direction === 'credit' ? 'Credit' : 'Debit']}
        error={errors.direction}
        onChange={value => setDirection(value === 'Credit' ? 'credit' : 'debit')}
      />
      <TextField
        label="Description"
        placeholder="e.g. Monthly groceries"
        value={description}
        error={errors.description}
        onChange={event => setDescription(event.target.value)}
        required
      />
      <SelectField
        label="Category"
        options={TRANSACTION_CATEGORIES}
        value={category}
        error={errors.category}
        onChange={event => setCategory(event.target.value)}
        required
      />
      <div className="mt-2 flex flex-wrap justify-end gap-3">
        <Button onClick={onClose} disabled={saving}>Cancel</Button>
        <Button type="submit" variant="primary" loading={saving}>Save transaction</Button>
      </div>
    </form>
  </Modal>;
}
