import { useEffect, useId, useRef, type ReactNode } from 'react';
import Button from './Button';

type ModalProps = { open: boolean; title: string; description: string; confirm?: { label: string; onClick: () => void; danger?: boolean }; onClose: () => void; children?: ReactNode };

export default function Modal({ open, title, description, confirm, onClose, children }: ModalProps) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const current = dialog.current;
    if (open && current && !current.open) { current.showModal(); cancel.current?.focus(); }
    if (!open && current?.open) current.close();
  }, [open]);

  return <dialog ref={dialog} aria-labelledby={`${id}-title`} aria-describedby={`${id}-description`}
    onCancel={event => { event.preventDefault(); onClose(); }} onClose={() => { if (open) onClose(); }}
    className="m-auto max-h-[90dvh] w-[calc(100%-var(--spacing)*8)] max-w-md overflow-y-auto rounded-panel border border-control bg-paper p-6 text-ink shadow-panel backdrop:bg-art-ink/60">
    <h2 id={`${id}-title`} className="text-2xl font-bold">{title}</h2>
    <p id={`${id}-description`} className="mt-2 text-sm text-muted">{description}</p>
    {children}
    <div className="mt-6 flex flex-wrap justify-end gap-3">
      <Button ref={cancel} onClick={onClose}>{confirm ? 'Cancel' : 'Close'}</Button>
      {confirm && <Button variant={confirm.danger ? 'danger' : 'primary'} onClick={() => { confirm.onClick(); onClose(); }}>{confirm.label}</Button>}
    </div>
  </dialog>;
}
