import { useId } from 'react';
import Icon from '../ui/Icon';

type ChoiceFieldProps = { kind: 'checkbox' | 'radio'; label: string; hint?: string; error?: string; disabled?: boolean; options: readonly string[]; selected: readonly string[]; onChange: (value: string) => void };

export default function ChoiceField({ kind, label, hint, error, disabled, options, selected, onChange }: ChoiceFieldProps) {
  const id = useId();
  return <fieldset disabled={disabled} className="min-w-0" aria-describedby={hint || error ? `${id}-hint` : undefined}>
    <legend className={`text-sm font-bold ${disabled ? 'text-muted' : ''}`}>{label}</legend>
    <div className="flex flex-wrap gap-x-4">
      {options.map(option => <label key={option} className={`flex min-h-11 items-center gap-2 rounded-field text-sm ${disabled ? 'cursor-not-allowed text-muted' : 'cursor-pointer'}`}>
        <input type={kind} name={id} disabled={disabled} checked={selected.includes(option)} aria-invalid={Boolean(error)} onChange={() => onChange(option)} className="size-4 accent-primary disabled:cursor-not-allowed" />{option}
      </label>)}
    </div>
    {(hint || error) && <div id={`${id}-hint`} className="grid gap-1 text-sm">{hint && <p className="text-muted">{hint}</p>}{error && <p className="flex items-center gap-1 text-danger"><Icon name="alert" />{error}</p>}</div>}
  </fieldset>;
}
