type PaginationProps = { page: number; total: number; onChange: (page: number) => void; label: string };

export default function Pagination({ page, total, onChange, label }: PaginationProps) {
  return <nav aria-label={label} className="flex flex-wrap gap-1">
    {Array.from({ length: total }, (_, index) => index + 1).map(value => <button key={value} type="button" aria-label={`Page ${value}`} aria-current={value === page ? 'page' : undefined} onClick={() => onChange(value)} className={`size-11 rounded-field border border-control text-sm font-semibold ${value === page ? 'bg-primary text-on-primary' : 'bg-paper hover:bg-soft'}`}>{value}</button>)}
  </nav>;
}
