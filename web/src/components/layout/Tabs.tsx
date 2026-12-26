import { useEffect, useId, useRef, useState, type ReactNode } from 'react';

type TabsProps = { label: string; tabs: readonly string[]; active: number; onChange: (index: number) => void; children: ReactNode };

export default function Tabs({ label, tabs, active, onChange, children }: TabsProps) {
  const id = useId();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const listRef = useRef<HTMLDivElement>(null);
  const [indicator, setIndicator] = useState({ left: 0, width: 0 });

  useEffect(() => {
    const activeEl = refs.current[active];
    if (!activeEl) return;
    setIndicator({ left: activeEl.offsetLeft, width: activeEl.offsetWidth });
  }, [active, tabs]);

  return <div>
    <div ref={listRef} role="tablist" aria-label={label} className="relative flex flex-wrap gap-1 rounded-field bg-soft p-1">
      <span aria-hidden="true" style={{ transform: `translateX(${indicator.left}px)`, width: `${indicator.width}px` }}
        className="pointer-events-none absolute start-0 top-1 h-[calc(100%-0.5rem)] rounded-field bg-paper shadow-press transition-[transform,width] duration-[var(--motion-medium)] ease-[var(--ease-smooth)]" />
      {tabs.map((tab, index) => <button key={tab} id={`${id}-${index}`} ref={el => { refs.current[index] = el; }} type="button" role="tab" aria-selected={active === index} tabIndex={active === index ? 0 : -1} aria-controls={`${id}-panel-${index}`}
        onClick={() => onChange(index)} onKeyDown={event => {
          const next = event.key === 'ArrowRight' ? (index + 1) % tabs.length : event.key === 'ArrowLeft' ? (index - 1 + tabs.length) % tabs.length : event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : null;
          if (next !== null) { event.preventDefault(); onChange(next); refs.current[next]?.focus(); }
        }} className={`relative z-10 min-h-11 rounded-field px-3 text-sm font-semibold transition-colors duration-[var(--motion-medium)] ${active === index ? 'text-primary underline underline-offset-4' : 'text-muted hover:text-ink'}`}>{tab}</button>)}
    </div>
    {tabs.map((tab, index) => <div key={tab} id={`${id}-panel-${index}`} role="tabpanel" aria-labelledby={`${id}-${index}`} tabIndex={0} hidden={index !== active} className="p-3 text-sm text-muted">{index === active && children}</div>)}
  </div>;
}
