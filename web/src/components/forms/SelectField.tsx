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
      <select {...props} id={id} aria-invalid={Boolean(error)} aria-describedby={hint || error ? `${id}-hint` : undefined} className={`min-h-11 w-full appearance-none rounded-field border bg-canvas ps-3 pe-8 text-sm font-medium disabled:cursor-not-allowed disabled:border-rule disabled:bg-soft disabled:text-muted ${error ? 'border-danger' : 'border-control'}`}>
        {options.map(option => <option key={option}>{option}</option>)}
      </select>
      <Icon name="chevron" className={`pointer-events-none absolute inset-e-3 top-1/2 size-4 -translate-y-1/2 ${props.disabled ? 'text-muted' : ''}`} />
    </div>
    {(hint || error) && <div id={`${id}-hint`} className="grid gap-1 text-sm">{hint && <p className="text-muted">{hint}</p>}{error && <p className="flex items-center gap-1 text-danger"><Icon name="alert" />{error}</p>}</div>}
  </div>;
}
