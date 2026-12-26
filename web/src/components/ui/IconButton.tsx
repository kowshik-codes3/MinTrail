import type { ButtonHTMLAttributes } from 'react';
import Icon, { type IconName } from './Icon';

const tones = { neutral: 'bg-paper hover:bg-soft', accent: 'bg-lilac hover:bg-blue', danger: 'bg-pink hover:bg-soft' };

type IconButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  icon: IconName;
  label: string;
  tone?: keyof typeof tones;
};

export default function IconButton({ icon, label, tone = 'neutral', className = '', ...props }: IconButtonProps) {
  return <button type="button" {...props} aria-label={label} title={label} className={`inline-grid size-11 shrink-0 place-items-center rounded-field border border-ink ${tones[tone]} ${className}`}><Icon name={icon} className="size-5" /></button>;
}
