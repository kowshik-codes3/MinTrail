import { useId } from 'react';

type ChoiceFieldProps = { kind: 'checkbox' | 'radio'; label: string; hint?: string; error?: string; options: readonly string[]; selected: readonly string[]; onChange: (value: string) => void };

export default function ChoiceField({ kind, label, hint, error, options, selected, onChange }: ChoiceFieldProps) {
  const id = useId();
  return <fieldset className="min-w-0" aria-describedby={hint || error ? `${id}-hint` : undefined}>
    <legend className="text-sm font-bold">{label}</legend>
    <div className="flex flex-wrap gap-x-4">
      {options.map(option => <label key={option} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-field text-sm">
        <input type={kind} name={id} checked={selected.includes(option)} aria-invalid={Boolean(error)} onChange={() => onChange(option)} className="size-4 accent-primary" />{option}
      </label>)}
    </div>
    {(hint || error) && <p id={`${id}-hint`} className={`text-sm ${error ? 'text-danger' : 'text-muted'}`}>{error ? `Error: ${error}` : hint}</p>}
  </fieldset>;
}
