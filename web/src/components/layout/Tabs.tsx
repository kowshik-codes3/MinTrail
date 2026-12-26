import { useId, useRef, type ReactNode } from 'react';

type TabsProps = { label: string; tabs: readonly string[]; active: number; onChange: (index: number) => void; children: ReactNode };

export default function Tabs({ label, tabs, active, onChange, children }: TabsProps) {
  const id = useId();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  return <div>
    <div role="tablist" aria-label={label} className="flex flex-wrap gap-1 rounded-field bg-soft p-1">
      {tabs.map((tab, index) => <button key={tab} id={`${id}-${index}`} ref={el => { refs.current[index] = el; }} type="button" role="tab" aria-selected={active === index} tabIndex={active === index ? 0 : -1} aria-controls={`${id}-panel-${index}`}
        onClick={() => onChange(index)} onKeyDown={event => {
          const next = event.key === 'ArrowRight' ? (index + 1) % tabs.length : event.key === 'ArrowLeft' ? (index - 1 + tabs.length) % tabs.length : event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : null;
          if (next !== null) { event.preventDefault(); onChange(next); refs.current[next]?.focus(); }
        }} className={`min-h-11 rounded-field px-3 text-sm font-semibold ${active === index ? 'bg-paper text-primary underline underline-offset-4' : 'text-muted hover:bg-paper'}`}>{tab}</button>)}
    </div>
    {tabs.map((tab, index) => <div key={tab} id={`${id}-panel-${index}`} role="tabpanel" aria-labelledby={`${id}-${index}`} tabIndex={0} hidden={index !== active} className="p-3 text-sm text-muted">{index === active && children}</div>)}
  </div>;
}
