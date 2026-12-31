import { useEffect, useState } from 'react';
import Button from './Button';
import Icon from './Icon';

type FeedbackStateProps = { variant: 'skeleton' | 'spinner' | 'empty' | 'error'; title: string; description?: string; action?: { label: string; onClick: () => void } };

const COLD_START_DELAY_MS = 3500;

function useColdStartNotice(active: boolean) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!active) {
      setSlow(false);
      return;
    }
    const timer = window.setTimeout(() => setSlow(true), COLD_START_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [active]);
  return slow;
}

export default function FeedbackState({ variant, title, description, action }: FeedbackStateProps) {
  const isSlow = useColdStartNotice(variant === 'skeleton' || variant === 'spinner');
  if (variant === 'skeleton') return <div role="status" aria-label={title} className="grid gap-2 rounded-field border border-rule bg-canvas p-4">
    <div className="flex items-center gap-3">
      <span className="size-11 shrink-0 animate-pulse rounded-field bg-rule" />
      <span className="grid w-full gap-2"><span className="h-3 w-3/4 animate-pulse rounded-full bg-rule" /><span className="h-3 w-1/2 animate-pulse rounded-full bg-rule" /></span>
    </div>
    {isSlow && <p className="text-xs text-muted">Waking up the Mintrail server — this can take up to 30–60 seconds on first load.</p>}
  </div>;
  if (variant === 'spinner') return <div role="status" className="grid gap-1 text-sm">
    <div className="flex min-h-11 items-center gap-3"><span aria-hidden="true" className="size-5 animate-spin rounded-full border-2 border-primary border-e-transparent" />{title}</div>
    {isSlow && <p className="text-xs text-muted">Waking up the Mintrail server — this can take up to 30–60 seconds on first load.</p>}
  </div>;
  return <div className="grid justify-items-start gap-2 rounded-field border border-rule bg-canvas p-4">
    <Icon name={variant === 'error' ? 'alert' : 'wallet'} className={`size-5 ${variant === 'error' ? 'text-danger' : 'text-primary'}`} />
    <p className="text-sm font-bold">{title}</p>
    {description && <p className="text-sm text-muted">{description}</p>}
    {action && <Button size="small" onClick={action.onClick}>{action.label}</Button>}
  </div>;
}
