import type { ComponentPropsWithRef, ReactNode } from 'react';
import Icon, { type IconName } from './Icon';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'google';
export type ButtonSize = 'small' | 'medium' | 'large';
export type ButtonState = 'default' | 'hover' | 'pressed' | 'focus' | 'disabled' | 'loading';

const styles: Record<ButtonVariant, [string, string]> = {
  primary: ['border-transparent text-on-primary', 'bg-primary-hover'],
  secondary: ['border-control text-ink', 'bg-soft'],
  ghost: ['border-transparent text-primary', 'bg-lilac'],
  danger: ['border-transparent text-on-danger', 'bg-danger-hover'],
  google: ['border-control text-ink', 'bg-soft'],
};
const fills: Record<ButtonVariant, string> = { primary: 'bg-primary enabled:hover:bg-primary-hover', secondary: 'bg-paper enabled:hover:bg-soft', ghost: 'bg-transparent enabled:hover:bg-lilac', danger: 'bg-danger enabled:hover:bg-danger-hover', google: 'bg-paper enabled:hover:bg-soft' };
const sizes: Record<ButtonSize, string> = { small: 'min-h-11 px-3 [@media(pointer:fine)]:min-h-8', medium: 'min-h-11 px-4', large: 'min-h-12 px-6 text-base' };

type ButtonProps = ComponentPropsWithRef<'button'> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  state?: ButtonState;
  icon?: IconName;
  children: ReactNode;
};

export default function Button({ variant = 'secondary', size = 'medium', state = 'default', icon, children, className = '', disabled, ...props }: ButtonProps) {
  const unavailable = disabled || state === 'disabled';
  const loading = state === 'loading';
  return (
    <button type="button" {...props} disabled={unavailable} aria-disabled={loading || undefined} aria-busy={loading || undefined}
      onClick={loading ? undefined : props.onClick}
      className={`inline-flex max-w-full items-center justify-center gap-2 rounded-field border text-sm font-semibold enabled:active:translate-y-px ${sizes[size]} ${unavailable ? 'border-rule bg-soft text-muted' : `${styles[variant][0]} ${state === 'hover' || state === 'pressed' ? styles[variant][1] : fills[variant]}`} ${state === 'pressed' ? 'translate-y-px ring-2 ring-control ring-inset' : ''} ${state === 'focus' ? 'outline-2 outline-offset-2 outline-primary' : ''} ${className}`}>
      {loading ? <span aria-hidden="true" className="size-4 animate-spin rounded-full border-2 border-current border-e-transparent" /> : variant === 'google' ? <Icon name="google" /> : icon && <Icon name={icon} />}{children}
    </button>
  );
}
