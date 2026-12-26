type SwitchProps = { label: string; checked: boolean; onChange: (checked: boolean) => void };

export default function Switch({ label, checked, onChange }: SwitchProps) {
  return <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)}
    className="flex min-h-11 w-fit max-w-full items-center gap-3 rounded-field text-start text-sm font-bold">
    <span aria-hidden="true" className={`flex h-6 w-11 shrink-0 items-center rounded-full border border-ink p-0.5 ${checked ? 'justify-end bg-lime' : 'justify-start bg-soft'}`}>
      <span className="size-4 rounded-full border border-ink bg-paper" />
    </span>
    {label}
  </button>;
}
