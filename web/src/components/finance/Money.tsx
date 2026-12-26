const formatter = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2, minimumFractionDigits: 2 });

type MoneyProps = { value: number; signed?: boolean; hidden?: boolean; className?: string };

export default function Money({ value, signed = false, hidden = false, className = '' }: MoneyProps) {
  const formatted = hidden ? '₹ ••••' : `${signed && value > 0 ? '+' : ''}${formatter.format(value)}`;
  return <span className={`font-extrabold tabular-nums ${className}`} aria-label={hidden ? 'Amount hidden' : undefined}>{formatted}</span>;
}
