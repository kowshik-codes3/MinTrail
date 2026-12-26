import type { ReactNode } from 'react';
import Icon, { type IconName } from './Icon';

const tones = { success: 'bg-lime', pending: 'bg-yellow', info: 'bg-blue', danger: 'bg-pink', category: 'bg-lilac' };

type BadgeProps = { tone: keyof typeof tones; children: ReactNode; icon?: IconName };

export default function Badge({ tone, children, icon }: BadgeProps) {
  return <span className={`inline-flex w-fit items-center gap-1.5 rounded-full border border-ink px-2.5 py-1 text-xs font-extrabold ${tones[tone]}`}>
    {icon && <Icon name={icon} className="size-3.5" />}{children}
  </span>;
}
