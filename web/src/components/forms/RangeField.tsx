import { useId } from 'react';

type RangeFieldProps = { label: string; value: number; onChange: (value: number) => void; hint?: string };

export default function RangeField({ label, value, onChange, hint }: RangeFieldProps) {
  const id = useId();
  return <div className="grid gap-1">
    <div className="flex justify-between gap-2 text-sm font-semibold"><label htmlFor={id}>{label}</label><output htmlFor={id} className="tabular-nums">{value}%</output></div>
    <input id={id} type="range" min={0} max={100} value={value} aria-valuetext={`${value}%`} aria-describedby={hint ? `${id}-hint` : undefined} onChange={event => onChange(event.target.valueAsNumber)} className="h-11 w-full cursor-pointer accent-primary" />
    {hint && <p id={`${id}-hint`} className="text-sm text-muted">{hint}</p>}
  </div>;
}
