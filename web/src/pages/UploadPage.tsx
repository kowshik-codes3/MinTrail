import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  confirmImport,
  previewImport,
  type ColumnMapping,
  type ImportConfirmResponse,
  type ImportPreviewResponse,
} from '../api/imports';
import { CategoryChip } from '../components/finance';
import { FileUpload, SelectField } from '../components/forms';
import { Badge, Button, FeedbackState, Notice } from '../components/ui';
import { CATEGORY_COLORS } from '../types/transaction';
import { formatTransactionDescription } from '../utils/description';
import { formatIsoDate, formatPaise } from '../utils/money';

const UNMAPPED = '— Not mapped —';
const MAPPING_FIELDS: { key: keyof ColumnMapping; label: string }[] = [
  { key: 'date', label: 'Date column' },
  { key: 'description', label: 'Description column' },
  { key: 'debit', label: 'Debit / withdrawal column' },
  { key: 'credit', label: 'Credit / deposit column' },
  { key: 'amount', label: 'Single amount column' },
  { key: 'balance', label: 'Balance column' },
  { key: 'reference', label: 'Reference / UTR column' },
];

type Step = 'upload' | 'preview' | 'summary';

const CONSENT_KEY_PREFIX = 'mintrail_upload_consent:';

function readUploadConsent(uid?: string): boolean {
  if (!uid) return false;
  try {
    return localStorage.getItem(`${CONSENT_KEY_PREFIX}${uid}`) === 'true';
  } catch {
    return false;
  }
}

export default function UploadPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [step, setStep] = useState<Step>('upload');
  const [consentGiven, setConsentGiven] = useState(() => readUploadConsent(user?.uid));
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ImportPreviewResponse | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping | null>(null);
  const [summary, setSummary] = useState<ImportConfirmResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState('');

  async function runPreview(selectedFile: File, override?: ColumnMapping) {
    setLoading(true);
    setError('');
    try {
      const data = await previewImport(selectedFile, override);
      setFile(selectedFile);
      setPreview(data);
      setMapping(data.active_mapping);
      setStep('preview');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not preview this file.');
    } finally {
      setLoading(false);
    }
  }

  async function handleConfirm() {
    if (!file || !mapping) return;
    setConfirming(true);
    setError('');
    try {
      const result = await confirmImport(file, mapping);
      setSummary(result);
      setStep('summary');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not import transactions.');
    } finally {
      setConfirming(false);
    }
  }

  function resetAll() {
    setStep('upload');
    setFile(null);
    setPreview(null);
    setMapping(null);
    setSummary(null);
    setError('');
  }

  const headerOptions = preview ? [UNMAPPED, ...preview.headers] : [UNMAPPED];

  return <section className="grid gap-6">
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Upload statement</h1>
        <p className="mt-1 text-sm text-muted">Import CSV or XLSX statements up to 10 MB and 5,000 rows. XLS and PDF are not supported yet.</p>
      </div>
      {step !== 'upload' && <Button variant="ghost" onClick={resetAll}>Upload another file</Button>}
    </div>

    {error && <Notice tone="danger" title="Import error" message={error} onDismiss={() => setError('')} />}

    {step === 'upload' && <div className="motion-enter grid gap-4 rounded-panel border border-rule bg-paper p-4 shadow-panel sm:p-6">
      <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-field border border-rule bg-canvas p-3 text-sm">
        <input
          type="checkbox"
          checked={consentGiven}
          onChange={event => {
            const next = event.target.checked;
            setConsentGiven(next);
            if (user?.uid) {
              try {
                if (next) localStorage.setItem(`${CONSENT_KEY_PREFIX}${user.uid}`, 'true');
                else localStorage.removeItem(`${CONSENT_KEY_PREFIX}${user.uid}`);
              } catch {
                // ignore storage errors
              }
            }
          }}
          className="mt-0.5 size-4 shrink-0 accent-primary"
        />
        <span>
          I understand my statement is parsed in memory (never saved as a file) and only transaction rows are stored in my private account.{' '}
          <Link to="/privacy" className="font-semibold text-primary underline underline-offset-4">Privacy &amp; data</Link>
        </span>
      </label>
      <FileUpload
        label="Drop your bank statement here"
        accept=".csv,.xlsx,.xls,.pdf"
        helperText={consentGiven ? 'CSV or XLSX · up to 10 MB (XLS and PDF not supported yet)' : 'Check the consent box above to enable statement upload'}
        unsupportedExtensions={['.xls', '.pdf']}
        disabled={loading || !consentGiven}
        onFileSelect={selected => void runPreview(selected)}
      />
      {loading && <FeedbackState variant="spinner" title="Reading and analysing statement…" />}
      <Notice
        tone="info"
        title="Privacy & format support"
        message="Statements are processed in memory and never saved as files. XLS and PDF import are not supported yet."
      />
    </div>}

    {step === 'preview' && preview && mapping && <div className="motion-enter grid gap-6">
      {/* Column mapping */}
      <div className="grid gap-4 rounded-panel border border-rule bg-paper p-4 shadow-panel sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold">Map columns</h2>
            <p className="mt-1 text-sm text-muted">
              File: <strong className="text-ink">{file?.name}</strong> · Adjust any column if the guess is wrong.
            </p>
          </div>
          <Button variant="secondary" loading={loading} onClick={() => file && void runPreview(file, mapping)}>
            Update preview
          </Button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {MAPPING_FIELDS.map(field => <SelectField
            key={field.key}
            label={field.label}
            options={headerOptions}
            value={mapping[field.key] ?? UNMAPPED}
            onChange={event => {
              const val = event.target.value === UNMAPPED ? null : event.target.value;
              setMapping(prev => (prev ? { ...prev, [field.key]: val } : prev));
            }}
          />)}
        </div>
      </div>

      {/* Preview counts */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <article className="rounded-panel border border-rule bg-paper p-4 shadow-panel">
          <p className="text-xs font-semibold text-muted uppercase">New</p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums text-gain">{preview.new_count}</p>
        </article>
        <article className="rounded-panel border border-rule bg-paper p-4 shadow-panel">
          <p className="text-xs font-semibold text-muted uppercase">Duplicate</p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums text-muted">{preview.duplicate_count}</p>
        </article>
        <article className="rounded-panel border border-rule bg-paper p-4 shadow-panel">
          <p className="text-xs font-semibold text-muted uppercase">Flagged</p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums text-warning">{preview.flagged_count}</p>
        </article>
        <article className="rounded-panel border border-rule bg-paper p-4 shadow-panel">
          <p className="text-xs font-semibold text-muted uppercase">Uncategorised</p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums text-ink">{preview.uncategorised_count}</p>
        </article>
      </div>

      {preview.flagged_count > 0 && <Notice
        tone="warning"
        title="Balance check warnings"
        message={`${preview.flagged_count} row${preview.flagged_count === 1 ? '' : 's'} failed the running balance check. Review before confirming.`}
      />}

      {/* Confirm bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-panel border border-rule bg-paper p-4 shadow-panel">
        <p className="text-sm text-muted">
          Preview saves nothing. Confirming imports <strong className="text-ink">{preview.new_count}</strong> new transaction{preview.new_count === 1 ? '' : 's'} and skips <strong className="text-ink">{preview.duplicate_count}</strong> duplicate{preview.duplicate_count === 1 ? '' : 's'}.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={resetAll} disabled={confirming}>Cancel</Button>
          <Button variant="primary" loading={confirming} disabled={preview.new_count === 0} onClick={() => void handleConfirm()}>
            Confirm import
          </Button>
        </div>
      </div>

      {/* Preview table */}
      {!preview.rows.length ? <FeedbackState variant="empty" title="No transaction rows found" description="Check the column mapping above and click Update preview." />
        : <>
          <div className="hidden overflow-x-auto rounded-panel border border-rule bg-paper shadow-panel sm:block" role="region" aria-label="Import preview table" tabIndex={0}>
            <table className="w-full text-start text-sm">
              <thead className="bg-soft text-muted">
                <tr>
                  <th scope="col" className="px-4 py-3 text-start">Status</th>
                  <th scope="col" className="px-4 py-3 text-start">Date</th>
                  <th scope="col" className="px-4 py-3 text-start">Description</th>
                  <th scope="col" className="px-4 py-3 text-start">Category</th>
                  <th scope="col" className="px-4 py-3 text-end">Amount</th>
                </tr>
              </thead>
              <tbody>
                {preview.rows.map(row => <tr key={row.row_number} className={`border-t border-rule ${row.is_duplicate ? 'opacity-65' : ''}`}>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {row.status === 'duplicate' && <Badge tone="info" icon="info">Duplicate</Badge>}
                    {row.status === 'flagged' && <Badge tone="pending" icon="alert">Flagged</Badge>}
                    {row.status === 'new' && <Badge tone="success" icon="check">New</Badge>}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-muted">{formatIsoDate(row.date)}</td>
                  <th scope="row" title={row.description} className="px-4 py-3 text-start font-semibold">{formatTransactionDescription(row.description)}</th>
                  <td className="px-4 py-3"><CategoryChip label={row.category} color={CATEGORY_COLORS[row.category] ?? 7} /></td>
                  <td className="px-4 py-3 text-end whitespace-nowrap">
                    <div className="inline-flex items-baseline gap-2">
                      <span className="text-xs font-medium text-muted">{row.direction === 'credit' ? 'Credit' : 'Debit'}</span>
                      <span className={`font-extrabold tabular-nums ${row.direction === 'credit' ? 'text-gain' : 'text-ink'}`}>
                        {formatPaise(row.amount_paise, row.direction)}
                      </span>
                    </div>
                  </td>
                </tr>)}
              </tbody>
            </table>
          </div>

          <div className="grid gap-3 sm:hidden" role="list" aria-label="Import preview list">
            {preview.rows.map(row => <article key={row.row_number} role="listitem" className={`grid gap-2 rounded-panel border border-rule bg-paper p-4 shadow-panel ${row.is_duplicate ? 'opacity-65' : ''}`}>
              <div className="flex items-start justify-between gap-2">
                {row.status === 'duplicate' && <Badge tone="info" icon="info">Duplicate</Badge>}
                {row.status === 'flagged' && <Badge tone="pending" icon="alert">Flagged</Badge>}
                {row.status === 'new' && <Badge tone="success" icon="check">New</Badge>}
                <span className="text-xs text-muted">{formatIsoDate(row.date)}</span>
              </div>
              <p title={row.description} className="text-sm font-bold break-words">{formatTransactionDescription(row.description)}</p>
              <div className="flex items-center justify-between gap-2">
                <CategoryChip label={row.category} color={CATEGORY_COLORS[row.category] ?? 7} />
                <span className={`text-sm font-extrabold tabular-nums ${row.direction === 'credit' ? 'text-gain' : 'text-ink'}`}>
                  {row.direction === 'credit' ? 'Credit ' : 'Debit '}{formatPaise(row.amount_paise, row.direction)}
                </span>
              </div>
            </article>)}
          </div>
        </>}
    </div>}

    {step === 'summary' && summary && <div className="motion-enter grid gap-6 rounded-panel border border-rule bg-paper p-6 shadow-panel">
      <Notice
        tone="success"
        title="Import complete"
        message={`Imported ${summary.imported} transaction${summary.imported === 1 ? '' : 's'} into your account.`}
      />
      <div className="grid gap-3 sm:grid-cols-3">
        <article className="rounded-panel border border-rule bg-canvas p-4">
          <p className="text-xs font-semibold text-muted uppercase">Imported</p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums text-gain">{summary.imported}</p>
        </article>
        <article className="rounded-panel border border-rule bg-canvas p-4">
          <p className="text-xs font-semibold text-muted uppercase">Skipped (duplicates)</p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums text-muted">{summary.skipped}</p>
        </article>
        <article className="rounded-panel border border-rule bg-canvas p-4">
          <p className="text-xs font-semibold text-muted uppercase">Uncategorised</p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums text-ink">{summary.uncategorised}</p>
        </article>
      </div>
      <div className="flex flex-wrap gap-3">
        <Button variant="primary" onClick={() => navigate('/transactions')}>View transactions</Button>
        <Button variant="secondary" onClick={resetAll}>Import another statement</Button>
      </div>
    </div>}
  </section>;
}
