import Icon from '../ui/Icon';

const statuses = {
  normal: { label: 'On track', icon: 'check', color: 'bg-primary' },
  near: { label: 'Near limit', icon: 'alert', color: 'bg-warning' },
  over: { label: 'Over limit', icon: 'alert', color: 'bg-danger' },
} as const;

type ProgressBarProps = { value: number; label: string; status?: keyof typeof statuses };

export default function ProgressBar({ value, label, status = 'normal' }: ProgressBarProps) {
  const current = statuses[status];
  const fill = Math.max(0, Math.min(100, value));
  return <div className="grid gap-2">
    <div className="flex flex-wrap justify-between gap-2 text-sm font-semibold">
      <span className="inline-flex items-center gap-2"><Icon name={current.icon} />{label} · {current.label}</span>
      <span className="tabular-nums">{value}%</span>
    </div>
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={fill} aria-valuetext={`${value}% · ${current.label}`} className="h-2 overflow-hidden rounded-full bg-soft ring-1 ring-rule">
      <div className={`motion-bar h-full rounded-full ${current.color}`} style={{ width: `${fill}%` }} />
    </div>
  </div>;
}
