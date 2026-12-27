import { useId } from 'react';
import Icon from '../ui/Icon';

type SwitchProps = { label: string; checked: boolean; onChange: (checked: boolean) => void; disabled?: boolean; hint?: string; error?: string };

export default function Switch({ label, checked, onChange, disabled, hint, error }: SwitchProps) {
  const id = useId();
  return <div className="grid gap-1">
    <button type="button" role="switch" aria-checked={checked} aria-invalid={Boolean(error)} aria-describedby={hint || error ? `${id}-hint` : undefined} disabled={disabled} onClick={() => onChange(!checked)}
      className="flex min-h-11 w-fit max-w-full items-center gap-3 rounded-field text-start text-sm font-bold disabled:cursor-not-allowed disabled:text-muted">
      <span aria-hidden="true" className={`flex h-6 w-11 shrink-0 items-center rounded-full border p-0.5 transition-[background-color,border-color] duration-[var(--motion-fast)] ease-[var(--ease-smooth)] ${checked ? 'justify-end' : 'justify-start'} ${disabled ? 'border-rule bg-soft' : checked ? 'border-switch-on bg-switch-on' : 'border-control bg-soft'}`}>
        <span className={`size-4 rounded-full border transition-[transform,background-color] duration-[var(--motion-fast)] ease-[var(--ease-bounce)] ${disabled ? 'border-rule bg-paper' : checked ? 'border-transparent bg-switch-thumb' : 'border-transparent bg-ink'}`} />
      </span>
      {label}
    </button>
    {(hint || error) && <div id={`${id}-hint`} className="grid gap-1 text-sm">{hint && <p className="text-muted">{hint}</p>}{error && <p className="flex items-center gap-1 text-danger"><Icon name="alert" />{error}</p>}</div>}
  </div>;
}
