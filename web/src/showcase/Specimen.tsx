import type { ReactNode } from 'react';

type SpecimenProps = { title: string; meta: string; children: ReactNode };

export default function Specimen({ title, meta, children }: SpecimenProps) {
  return <article className="min-w-0 rounded-panel border border-rule bg-paper shadow-panel">
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule px-4 py-3 sm:px-6">
      <h3 className="text-base font-extrabold">{title}</h3>
      <span className="rounded-full bg-soft px-2.5 py-1 font-mono text-xs font-medium text-muted">{meta}</span>
    </div>
    <div className="p-4 sm:p-6">{children}</div>
  </article>;
}
