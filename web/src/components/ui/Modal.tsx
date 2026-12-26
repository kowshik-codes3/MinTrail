import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import Button from './Button';

type ModalProps = { open: boolean; title: string; description: string; confirm?: { label: string; onClick: () => void; danger?: boolean }; hideActions?: boolean; onClose: () => void; children?: ReactNode };

export default function Modal({ open, title, description, confirm, hideActions = false, onClose, children }: ModalProps) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const [closing, setClosing] = useState(false);

  useEffect(() => {
    const current = dialog.current;
    if (!current) return;
    if (open) {
      setClosing(false);
      if (!current.open) {
        opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        current.showModal();
        cancel.current?.focus();
      }
      return;
    }
    if (current.open) {
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reduced) {
        current.close();
        opener.current?.focus();
        opener.current = null;
        return;
      }
      setClosing(true);
      const timer = window.setTimeout(() => {
        if (current.open) current.close();
        setClosing(false);
        opener.current?.focus();
        opener.current = null;
      }, 280);
      return () => window.clearTimeout(timer);
    }
  }, [open]);

  const panelClass = confirm?.danger ? 'motion-modal-panel-calm' : 'motion-modal-panel';

  return <dialog ref={dialog} data-closing={closing ? 'true' : undefined} aria-labelledby={`${id}-title`} aria-describedby={`${id}-description`}
    onCancel={event => { event.preventDefault(); onClose(); }} onClose={() => { if (open) onClose(); }}
    className={`${panelClass} m-auto max-h-[90dvh] w-[calc(100%-var(--spacing)*8)] max-w-md overflow-y-auto rounded-panel border border-control bg-paper p-6 text-ink shadow-panel backdrop:bg-art-ink/60`}>
    <h2 id={`${id}-title`} className="text-2xl font-bold">{title}</h2>
    <p id={`${id}-description`} className="mt-2 text-sm text-muted">{description}</p>
    {children}
    {!hideActions && <div className="mt-6 flex flex-wrap justify-end gap-3">
      <Button ref={cancel} onClick={onClose}>{confirm ? 'Cancel' : 'Close'}</Button>
      {confirm && <Button variant={confirm.danger ? 'danger' : 'primary'} onClick={() => { confirm.onClick(); onClose(); }}>{confirm.label}</Button>}
    </div>}
  </dialog>;
}
