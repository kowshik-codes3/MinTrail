import Icon, { type IconName } from '../ui/Icon';
import FeedbackState from '../ui/FeedbackState';
import Money from './Money';
import ProgressBar from './ProgressBar';
import { formatDate } from '../../finance';

type FinanceCardProps = { title: string; amount: number; amountClassName?: string; hidden?: boolean; loading?: boolean; empty?: string; error?: string; onRetry?: () => void } & (
  { variant: 'stat'; detail: string } |
  { variant: 'goal'; target: number; start: Date; end: Date } |
  { variant: 'budget'; limit: number; category: string } |
  { variant: 'recurring'; kind: 'Subscription' | 'EMI'; due: Date }
);
const icons: Record<FinanceCardProps['variant'], IconName> = { stat: 'rupee', goal: 'target', budget: 'chart', recurring: 'calendar' };

export default function FinanceCard(props: FinanceCardProps) {
  const { title, amount, amountClassName = '', variant, hidden, loading, empty, error, onRetry } = props;
  const ratio = variant === 'goal' ? props.target : variant === 'budget' ? props.limit : 0;
  const percent = ratio > 0 ? Math.round(amount / ratio * 100) : 0;
  return <article className="motion-enter grid min-w-0 gap-3 rounded-panel border border-rule bg-canvas p-4">
    <div className="flex items-center gap-2 text-sm font-semibold"><span className="grid size-8 place-items-center rounded-field bg-lilac text-primary"><Icon name={icons[variant]} /></span>{title}</div>
    {loading ? <FeedbackState variant="skeleton" title={`Loading ${title}`} />
      : error ? <FeedbackState variant="error" title={`Couldn’t load ${title}`} description={error} action={onRetry ? { label: 'Retry', onClick: onRetry } : undefined} />
      : empty ? <FeedbackState variant="empty" title="No data yet" description={empty} />
      : <>
        <Money value={amount} hidden={hidden} className={`break-words text-2xl ${amountClassName}`} />
        <p className="text-sm text-muted">
          {variant === 'stat' && props.detail}
          {variant === 'goal' && <>{formatDate(props.start)} – {formatDate(props.end)}</>}
          {variant === 'budget' && <>{props.category} · Limit <Money value={props.limit} hidden={hidden} /></>}
          {variant === 'recurring' && <>{props.kind} · Due {formatDate(props.due)}</>}
        </p>
        {(variant === 'budget' || variant === 'goal') && <ProgressBar value={percent} label={variant === 'goal' ? 'Saved' : 'Spent'} status={variant === 'goal' ? 'normal' : percent > 100 ? 'over' : percent >= 80 ? 'near' : 'normal'} />}
      </>}
  </article>;
}
