import { useState } from 'react';
import FeedbackState from '../ui/FeedbackState';
import Money from './Money';
import { chartColors, type CategoryColor } from './CategoryChip';

export type ChartPoint = { label: string; value: number; color: CategoryColor };
type FinanceChartProps = { title: string; variant: 'donut' | 'bar' | 'line'; data: readonly ChartPoint[]; hidden?: boolean; loading?: boolean; error?: string; onRetry?: () => void; emptyMessage?: string };

const formatTick = (value: number) => {
  if (value === 0) return '₹0';
  if (value >= 1000) return `₹${Number.isInteger(value / 1000) ? value / 1000 : (value / 1000).toFixed(1)}k`;
  return `₹${Math.round(value)}`;
};

const gridLevels = [15, 43, 72, 100];

export default function FinanceChart({ title, variant, data, hidden, loading, error, onRetry, emptyMessage }: FinanceChartProps) {
  const [selected, setSelected] = useState(0);
  const [preview, setPreview] = useState<number | null>(null);
  if (loading) return <figure className="grid min-w-0 gap-4" aria-label={title}><FeedbackState variant="skeleton" title={`Loading ${title}`} /></figure>;
  if (error) return <figure className="grid min-w-0 gap-4" aria-label={title}><FeedbackState variant="error" title={`Couldn’t load ${title}`} description={error} action={onRetry ? { label: 'Retry', onClick: onRetry } : undefined} /></figure>;
  if (!data.length) return <figure className="grid min-w-0 gap-4" aria-label={title}><FeedbackState variant="empty" title="No chart data" description={emptyMessage ?? 'Data points will appear here when available.'} /></figure>;
  const index = preview ?? selected;
  const max = Math.max(1, ...data.map(item => item.value));
  const total = data.reduce((acc, item) => acc + item.value, 0);
  const plotLeft = 48;
  const plotRight = 306;
  const plotSpan = plotRight - plotLeft;
  const positions = data.map((item, i) => ({ x: plotLeft + (data.length === 1 ? plotSpan / 2 : i * (plotSpan / (data.length - 1))), y: 100 - 85 * item.value / max }));
  const active = data[index];
  const dash = (i: number) => data.slice(0, i).reduce((sum, item) => sum + item.value, 0) / (total || 1) * 100;

  return <figure className="grid min-w-0 gap-4" aria-label={title}>
    <div className="grid min-h-32 place-items-center">
      {variant === 'donut' ? <svg aria-hidden="true" viewBox="0 0 128 128" className="size-32">
        <circle cx="64" cy="64" r="48" fill="none" className="stroke-soft" strokeWidth="20" />
        {data.map((item, i) => <circle key={item.label} cx="64" cy="64" r="48" pathLength="100" transform="rotate(-90 64 64)" fill="none" stroke={`var(--color-chart-${item.color + 1})`} strokeWidth={index === i ? 24 : 18} strokeDasharray={`${Math.max(0, item.value / (total || 1) * 100 - 1)} 100`} strokeDashoffset={-dash(i)} className="transition-[stroke-width,stroke-dasharray,stroke-dashoffset] duration-[var(--motion-medium)] ease-[var(--ease-smooth)]" onPointerEnter={() => setPreview(i)} onPointerLeave={() => setPreview(null)} />)}
      </svg> : <svg aria-hidden="true" viewBox="0 0 326 124" className="w-full max-w-sm overflow-visible">
        {gridLevels.map(y => {
          const tick = y === 100 ? 0 : y === 15 ? max : Math.round(((100 - y) / 85) * max);
          return <g key={y}>
            <line x1={plotLeft - 8} x2={plotRight + 10} y1={y} y2={y} className="stroke-rule" />
            <text x={plotLeft - 12} y={y + 3} textAnchor="end" className="fill-muted text-[8.5px] font-medium tabular-nums">{hidden ? '•••' : formatTick(tick)}</text>
          </g>;
        })}
        {variant === 'line' && <polyline points={positions.map(({ x, y }) => `${x},${y}`).join(' ')} fill="none" className="stroke-primary" strokeWidth="3" />}
        {positions.map(({ x, y }, i) => {
          const shortLabel = data[i].label.length > 6 ? `${data[i].label.slice(0, 5)}…` : data[i].label;
          return <g key={data[i].label}>
            {variant === 'line'
              ? <circle cx={x} cy={y} r={index === i ? 6 : 4} className="fill-primary stroke-paper transition-[r,cy] duration-[var(--motion-medium)] ease-[var(--ease-smooth)]" strokeWidth="2" onPointerEnter={() => setPreview(i)} onPointerLeave={() => setPreview(null)} />
              : <rect x={x - 10} y={y} width="20" height={100 - y} rx="3" fill={`var(--color-chart-${data[i].color + 1})`} className={`transition-[height,y,stroke] duration-[var(--motion-medium)] ease-[var(--ease-smooth)] ${index === i ? 'stroke-ink' : ''}`} strokeWidth="2" onPointerEnter={() => setPreview(i)} onPointerLeave={() => setPreview(null)} />}
            <text x={x} y={116} textAnchor="middle" className="fill-muted text-[8.5px] font-medium">{shortLabel}</text>
          </g>;
        })}
      </svg>}
    </div>
    {active && <div className="flex flex-wrap justify-between gap-2 rounded-field border border-rule bg-soft p-2 text-sm" aria-label={`${title} data tooltip`}>
      <span className="font-semibold">{active.label}</span><Money value={active.value} hidden={hidden} />
    </div>}
    <figcaption className="flex flex-wrap gap-1" aria-label={`${title} legend`}>
      {data.map((item, i) => <button key={item.label} type="button" aria-pressed={selected === i}
        onPointerEnter={event => { if (event.pointerType !== 'touch') setPreview(i); }} onPointerLeave={() => setPreview(null)}
        onFocus={() => setPreview(i)} onBlur={() => setPreview(null)} onClick={() => { setPreview(null); setSelected(i); }}
        className={`inline-flex min-h-11 items-center gap-1.5 rounded-field border px-2 text-sm font-medium ${selected === i ? 'border-control bg-soft underline underline-offset-4' : 'border-transparent text-muted hover:bg-soft'}`}>
        <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${variant === 'line' ? 'bg-primary' : chartColors[item.color]}`} />{item.label}
      </button>)}
    </figcaption>
  </figure>;
}
