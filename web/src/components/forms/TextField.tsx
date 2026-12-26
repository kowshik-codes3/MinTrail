import { useId, type InputHTMLAttributes } from 'react';
import Icon, { type IconName } from '../ui/Icon';

type TextFieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  icon?: IconName;
  prefix?: string;
  hint?: string;
  error?: string;
};

export default function TextField({ label, icon, prefix, hint, error, id: providedId, className = '', ...props }: TextFieldProps) {
  const generatedId = useId();
  const id = providedId ?? generatedId;
  return <div className={`grid min-w-0 content-start gap-2 ${className}`}>
    <label className="text-sm font-bold" htmlFor={id}>{label}</label>
    <div className="relative">
      {prefix && <span aria-hidden="true" className="pointer-events-none absolute inset-s-3 top-1/2 -translate-y-1/2 text-muted">{prefix}</span>}
      {icon && <Icon name={icon} className="pointer-events-none absolute inset-s-3 top-1/2 size-5 -translate-y-1/2 text-muted" />}
      <input {...props} id={id} aria-invalid={Boolean(error)} aria-describedby={error || hint ? `${id}-hint` : undefined}
        className={`min-h-11 w-full min-w-0 rounded-field border bg-canvas px-3 text-sm font-medium tabular-nums placeholder:text-muted disabled:cursor-not-allowed disabled:border-rule disabled:bg-soft disabled:text-muted ${icon || prefix ? 'ps-8' : ''} ${error ? 'border-danger' : 'border-control'}`} />
    </div>
    {(error || hint) && <div id={`${id}-hint`} className="grid gap-1 text-sm">{hint && <p className="text-muted">{hint}</p>}{error && <p className="flex items-center gap-1 text-danger"><Icon name="alert" />{error}</p>}</div>}
  </div>;
}
