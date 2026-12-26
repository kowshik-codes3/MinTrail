import { useId } from 'react';
import Button from '../ui/Button';

type ChatInputProps = { value: string; onChange: (value: string) => void; onSend: () => void; busy?: boolean };

export default function ChatInput({ value, onChange, onSend, busy }: ChatInputProps) {
  const id = useId();
  return <form onSubmit={event => { event.preventDefault(); if (!busy && value.trim()) onSend(); }} className="grid gap-2">
    <label htmlFor={id} className="text-sm font-semibold">Message</label>
    <div className="flex min-w-0 gap-2">
      <input id={id} value={value} onChange={event => onChange(event.target.value)} placeholder="Ask about your sample finances" className="min-h-11 min-w-0 flex-1 rounded-field border border-control bg-canvas px-3 text-sm placeholder:text-muted" />
      <Button type="submit" variant="primary" disabled={!value.trim() || busy}>Send</Button>
    </div>
  </form>;
}
