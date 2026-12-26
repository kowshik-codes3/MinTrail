import { useState } from 'react';
import Money from './Money';
import { chartColors, type CategoryColor } from './CategoryChip';

export type ChartPoint = { label: string; value: number; color: CategoryColor };
type FinanceChartProps = { title: string; variant: 'donut' | 'bar' | 'line'; data: readonly ChartPoint[]; hidden?: boolean };

export default function FinanceChart({ title, variant, data, hidden }: FinanceChartProps) {
  const [selected, setSelected] = useState(0);
  const [preview, setPreview] = useState<number | null>(null);
  const index = preview ?? selected;
  const max = Math.max(1, ...data.map(item => item.value));
  const total = data.reduce((acc, item) => acc + item.value, 0);
  const positions = data.map((item, i) => ({ x: 15 + i * (270 / Math.max(1, data.length - 1)), y: 100 - 85 * item.value / max }));
  const active = data[index];
  const dash = (i: number) => data.slice(0, i).reduce((sum, item) => sum + item.value, 0) / (total || 1) * 100;

  return <figure className="grid min-w-0 gap-4" aria-label={title}>
    <div className="grid min-h-32 place-items-center">
      {variant === 'donut' ? <svg aria-hidden="true" viewBox="0 0 128 128" className="size-32">
        <circle cx="64" cy="64" r="48" fill="none" className="stroke-soft" strokeWidth="20" />
        {data.map((item, i) => <circle key={item.label} cx="64" cy="64" r="48" pathLength="100" transform="rotate(-90 64 64)" fill="none" stroke={`var(--color-chart-${item.color + 1})`} strokeWidth={index === i ? 24 : 18} strokeDasharray={`${Math.max(0, item.value / (total || 1) * 100 - 1)} 100`} strokeDashoffset={-dash(i)} onPointerEnter={() => setPreview(i)} onPointerLeave={() => setPreview(null)} />)}
      </svg> : <svg aria-hidden="true" viewBox="0 0 300 110" className="w-full max-w-sm overflow-visible">
        {[28, 52, 76, 100].map(y => <line key={y} x1="0" x2="300" y1={y} y2={y} className="stroke-rule" />)}
        {variant === 'line' && <polyline points={positions.map(({ x, y }) => `${x},${y}`).join(' ')} fill="none" className="stroke-primary" strokeWidth="3" />}
        {positions.map(({ x, y }, i) => variant === 'line'
          ? <circle key={data[i].label} cx={x} cy={y} r={index === i ? 6 : 4} fill={`var(--color-chart-${data[i].color + 1})`} className="stroke-paper" strokeWidth="2" onPointerEnter={() => setPreview(i)} onPointerLeave={() => setPreview(null)} />
          : <rect key={data[i].label} x={x - 10} y={y} width="20" height={100 - y} rx="3" fill={`var(--color-chart-${data[i].color + 1})`} className={index === i ? 'stroke-ink' : ''} strokeWidth="2" onPointerEnter={() => setPreview(i)} onPointerLeave={() => setPreview(null)} />)}
      </svg>}
    </div>
    {active && <div className="flex flex-wrap justify-between gap-2 rounded-field border border-rule bg-soft p-2 text-sm" role="status" aria-label={`${title} data tooltip`}>
      <span className="font-semibold">{active.label}</span><Money value={active.value} hidden={hidden} />
    </div>}
    <figcaption className="flex flex-wrap gap-1" aria-label={`${title} legend`}>
      {data.map((item, i) => <button key={item.label} type="button" aria-pressed={selected === i}
        onPointerEnter={event => { if (event.pointerType !== 'touch') setPreview(i); }} onPointerLeave={() => setPreview(null)}
        onFocus={() => setPreview(i)} onBlur={() => setPreview(null)} onClick={() => { setPreview(null); setSelected(i); }}
        className={`inline-flex min-h-11 items-center gap-1.5 rounded-field border px-2 text-sm font-medium ${selected === i ? 'border-control bg-soft underline underline-offset-4' : 'border-transparent text-muted hover:bg-soft'}`}>
        <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${chartColors[item.color]}`} />{item.label}
      </button>)}
    </figcaption>
  </figure>;
}
