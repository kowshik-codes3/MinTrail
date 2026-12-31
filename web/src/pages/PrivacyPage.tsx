import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { deleteMyAccount } from '../api/account';
import { APP_NAME } from '../brand';
import { TextField } from '../components/forms';
import { Button, Modal, Notice } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { usePreferences } from '../hooks/usePreferences';

export default function PrivacyPage() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  usePreferences();

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');

  const canDelete = typed.trim() === 'DELETE';

  async function handleDeleteAccount() {
    if (!canDelete) return;
    setDeleting(true);
    setError('');
    try {
      const uid = user?.uid;
      await deleteMyAccount('DELETE');
      if (uid) {
        try {
          localStorage.removeItem(`mintrail_recent_searches:${uid}`);
          localStorage.removeItem(`mintrail_upload_consent:${uid}`);
        } catch {
          // ignore storage errors
        }
      }
      setConfirmOpen(false);
      await signOut();
      navigate('/signin', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete your account.');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <main className="mx-auto grid w-full max-w-2xl gap-6 px-4 py-8 text-ink sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Privacy &amp; data</h1>
          <p className="mt-1 text-sm text-muted">How {APP_NAME} stores, uses, and deletes your information.</p>
        </div>
        <Link
          to={user ? '/dashboard' : '/signin'}
          className="text-sm font-semibold text-primary underline underline-offset-4"
        >
          {user ? 'Back to dashboard' : 'Back to sign in'}
        </Link>
      </div>

      <article className="grid gap-3 rounded-panel border border-rule bg-paper p-5 shadow-panel">
        <h2 className="text-lg font-extrabold">What we store</h2>
        <ul className="grid list-disc gap-1.5 ps-5 text-sm text-muted">
          <li>Your Google account identifier, display name, and email (via Firebase Authentication).</li>
          <li>Transactions you add manually or import from CSV/XLSX statements (date, amount in paise, debit/credit, description, payee, note hint, reference, category).</li>
          <li>Your custom categories, payee labels, budgets, recurring commitments, financial profile, debts, goals, and investment holdings (name, type, value, as-of date).</li>
        </ul>
      </article>

      <article className="grid gap-3 rounded-panel border border-rule bg-paper p-5 shadow-panel">
        <h2 className="text-lg font-extrabold">What we never store</h2>
        <ul className="grid list-disc gap-1.5 ps-5 text-sm text-muted">
          <li>Raw CSV, XLSX, or CAS PDF files — statements are parsed in memory and PDF temp files are deleted immediately after parsing.</li>
          <li>CAS PDF passwords — never stored or logged.</li>
          <li>PAN numbers, postal addresses, phone numbers, or bank credentials.</li>
          <li>Transaction details or auth tokens in server logs.</li>
        </ul>
      </article>

      <article className="grid gap-3 rounded-panel border border-rule bg-paper p-5 shadow-panel">
        <h2 className="text-lg font-extrabold">Why we store it</h2>
        <p className="text-sm text-muted">
          Your data is used strictly to display your dashboard, search and categorise your own transactions, detect recurring commitments, and calculate estimates for your monthly plan and goals. Every query is scoped to your signed-in account. {APP_NAME} does not sell or share your data.
        </p>
      </article>

      {user ? (
        <article className="grid gap-4 rounded-panel border border-danger bg-paper p-5 shadow-panel">
          <div>
            <h2 className="text-lg font-extrabold text-danger">Delete my account and data</h2>
            <p className="mt-1 text-sm text-muted">
              Permanently removes your Firebase sign-in account and all Mintrail records (transactions, labels, budgets, commitments, profile, debts, goals, holdings, and custom categories). This cannot be undone.
            </p>
          </div>
          {error && <Notice tone="danger" title="Could not delete account" message={error} onDismiss={() => setError('')} />}
          <div>
            <Button
              variant="danger"
              onClick={() => {
                setTyped('');
                setError('');
                setConfirmOpen(true);
              }}
            >
              Delete my account and data
            </Button>
          </div>
        </article>
      ) : (
        <Notice
          tone="info"
          title="How to delete your data"
          message="Sign in and open Privacy & data from the footer to permanently delete your account and all saved records."
        />
      )}

      <Modal
        open={confirmOpen}
        onClose={() => {
          if (!deleting) setConfirmOpen(false);
        }}
        hideActions
        title="Delete your account permanently?"
        description='All of your Mintrail records and your sign-in account will be permanently deleted. Type DELETE below to confirm.'
      >
        <div className="mt-5 grid gap-4">
          <TextField
            label="Type DELETE to confirm"
            placeholder="DELETE"
            autoComplete="off"
            value={typed}
            onChange={event => setTyped(event.target.value)}
          />
          {error && <Notice tone="danger" title="Deletion failed" message={error} />}
          <div className="flex flex-wrap justify-end gap-3">
            <Button onClick={() => setConfirmOpen(false)} disabled={deleting}>
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={deleting}
              disabled={!canDelete}
              onClick={() => void handleDeleteAccount()}
            >
              Permanently delete
            </Button>
          </div>
        </div>
      </Modal>
    </main>
  );
}
