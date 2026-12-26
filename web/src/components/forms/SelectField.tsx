import { useId, type SelectHTMLAttributes } from 'react';
import Icon from '../ui/Icon';

type SelectFieldProps = SelectHTMLAttributes<HTMLSelectElement> & {
  label: string;
  options: readonly string[];
  hint?: string;
  error?: string;
};

export default function SelectField({ label, options, hint, error, id: providedId, ...props }: SelectFieldProps) {
  const generatedId = useId();
  const id = providedId ?? generatedId;
  return <div className="grid min-w-0 gap-2">
    <label htmlFor={id} className="text-sm font-bold">{label}</label>
    <div className="relative">
      <select {...props} id={id} aria-invalid={Boolean(error)} aria-describedby={hint || error ? `${id}-hint` : undefined} className={`min-h-11 w-full appearance-none rounded-field border bg-canvas ps-3 pe-8 text-sm font-medium ${error ? 'border-danger' : 'border-control'}`}>
        {options.map(option => <option key={option}>{option}</option>)}
      </select>
      <Icon name="chevron" className="pointer-events-none absolute inset-e-3 top-1/2 size-4 -translate-y-1/2" />
    </div>
    {(hint || error) && <p id={`${id}-hint`} className={`text-sm ${error ? 'text-danger' : 'text-muted'}`}>{error ? `Error: ${error}` : hint}</p>}
  </div>;
}
