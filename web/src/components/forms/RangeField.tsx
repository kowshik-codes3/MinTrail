import { useId } from 'react';
import Icon from '../ui/Icon';

type RangeFieldProps = { label: string; value: number; onChange: (value: number) => void; hint?: string; error?: string; disabled?: boolean };

export default function RangeField({ label, value, onChange, hint, error, disabled }: RangeFieldProps) {
  const id = useId();
  return <div className="grid gap-1">
    <div className={`flex justify-between gap-2 text-sm font-semibold ${disabled ? 'text-muted' : ''}`}><label htmlFor={id}>{label}</label><output htmlFor={id} className="tabular-nums">{value}%</output></div>
    <input id={id} type="range" min={0} max={100} value={value} disabled={disabled} aria-invalid={Boolean(error)} aria-valuetext={`${value}%`} aria-describedby={hint || error ? `${id}-hint` : undefined} onChange={event => onChange(event.target.valueAsNumber)} className="h-11 w-full cursor-pointer accent-primary disabled:cursor-not-allowed disabled:opacity-50" />
    {(hint || error) && <div id={`${id}-hint`} className="grid gap-1 text-sm">{hint && <p className="text-muted">{hint}</p>}{error && <p className="flex items-center gap-1 text-danger"><Icon name="alert" />{error}</p>}</div>}
  </div>;
}
