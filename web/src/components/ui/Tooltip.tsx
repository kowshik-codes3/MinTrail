import { useId, useState } from 'react';
import Button from './Button';

type TooltipProps = { label: string; text: string };
export default function Tooltip({ label, text }: TooltipProps) {
  const id = useId();
  const [open, setOpen] = useState(false);
  return <div className="relative w-fit" onPointerEnter={event => { if (event.pointerType !== 'touch') setOpen(true); }} onPointerLeave={() => setOpen(false)}>
    <Button icon="info" aria-describedby={id} aria-expanded={open} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)} onClick={() => setOpen(prev => !prev)} onKeyDown={event => { if (event.key === 'Escape') setOpen(false); }}>{label}</Button>
    <span id={id} role="tooltip" className={open ? 'motion-tooltip absolute start-0 bottom-full z-10 mb-1 block w-52 origin-bottom-left rounded-field bg-ink p-2 text-sm text-paper' : 'sr-only'}>{text}</span>
  </div>;
}
