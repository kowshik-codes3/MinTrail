import CategoryChip, { type CategoryColor } from './CategoryChip';
import Money from './Money';
import FeedbackState from '../ui/FeedbackState';
import { formatDate } from '../../finance';

export type Transaction = { id: string; title: string; category: string; color: CategoryColor; value: number; date: Date };

type TransactionTableProps = { rows: readonly Transaction[]; hidden?: boolean; loading?: boolean; error?: string; onRetry?: () => void; emptyMessage?: string };

export default function TransactionTable({ rows, hidden, loading, error, onRetry, emptyMessage }: TransactionTableProps) {
  if (loading) return <FeedbackState variant="skeleton" title="Loading transactions" />;
  if (error) return <FeedbackState variant="error" title="Couldn’t load transactions" description={error} action={onRetry ? { label: 'Retry', onClick: onRetry } : undefined} />;
  if (!rows.length) return <FeedbackState variant="empty" title="No transactions" description={emptyMessage ?? 'Matching transactions will appear here.'} />;
  return <div className="overflow-x-auto rounded-field border border-rule" role="region" aria-label="Sample transactions" tabIndex={0}>
    <table className="w-full text-start text-sm">
      <thead className="bg-soft text-muted"><tr>{['Transaction', 'Date', 'Category', 'Amount'].map(column => <th scope="col" key={column} className={`px-3 py-2 ${column === 'Amount' ? 'text-end' : 'text-start'}`}>{column}</th>)}</tr></thead>
      <tbody>
        {rows.map(row => <tr key={row.id} className="border-t border-rule">
          <th scope="row" className="px-3 py-3 text-start font-semibold">{row.title}</th>
          <td className="px-3 py-3 whitespace-nowrap text-muted">{formatDate(row.date)}</td>
          <td className="px-3 py-3"><CategoryChip label={row.category} color={row.color} /></td>
          <td className="px-3 py-3 text-end whitespace-nowrap"><Money value={row.value} signed hidden={hidden} className={row.value >= 0 ? 'text-gain' : 'text-ink'} /></td>
        </tr>)}
      </tbody>
    </table>
  </div>;
}
