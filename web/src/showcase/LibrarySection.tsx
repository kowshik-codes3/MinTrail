import type { ReactNode } from 'react';
import Icon, { type IconName } from '../components/ui/Icon';

const colors = { lilac: 'bg-lilac', blue: 'bg-blue', pink: 'bg-pink', lime: 'bg-lime' };

export type LibrarySectionProps = {
  id: string;
  number: string;
  title: string;
  description: string;
  icon: IconName;
  color: keyof typeof colors;
  children: ReactNode;
};

export default function LibrarySection({ id, number, title, description, icon, color, children }: LibrarySectionProps) {
  return <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-5">
    <div className="mb-4 flex items-center gap-3">
      <span className={`grid size-11 shrink-0 place-items-center rounded-field border border-rule ${colors[color]}`}><Icon name={icon} className="size-5" /></span>
      <div>
        <h2 id={`${id}-title`} tabIndex={-1} className="rounded-field text-xl leading-tight font-extrabold tracking-tight focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet">{title}</h2>
        <p className="mt-1 text-sm text-muted">{description}</p>
      </div>
      <span aria-hidden="true" className="ms-2 hidden h-px flex-1 bg-rule sm:block" />
      <span aria-hidden="true" className="hidden text-sm font-medium tabular-nums text-muted sm:block">{number} / 08</span>
    </div>
    {children}
  </section>;
}
