import { Icon } from '../ui';

type PaginationProps = { page: number; total: number; onChange: (page: number) => void; label: string };

function getPageItems(page: number, total: number): (number | 'ellipsis')[] {
  if (total <= 6) {
    return Array.from({ length: total }, (_, index) => index + 1);
  }
  // Show a clean window of 5 pages around the current page
  let start = 1;
  let end = 5;
  if (page > 3) {
    start = Math.min(page - 2, total - 4);
    end = Math.min(start + 4, total);
  }

  const items: (number | 'ellipsis')[] = [];
  if (start > 1) {
    items.push(1);
    if (start > 2) items.push('ellipsis');
  }
  for (let i = start; i <= end; i += 1) {
    items.push(i);
  }
  if (end < total) {
    if (end < total - 1) items.push('ellipsis');
    items.push(total);
  }
  return items;
}

export default function Pagination({ page, total, onChange, label }: PaginationProps) {
  const items = getPageItems(page, total);
  const btnBase = 'inline-grid size-11 shrink-0 place-items-center rounded-field border text-sm font-semibold transition-[transform,background-color,border-color,color] duration-[var(--motion-fast)] ease-[var(--ease-bounce)] enabled:hover:-translate-y-px enabled:active:scale-[0.96] disabled:cursor-not-allowed disabled:border-rule disabled:bg-soft disabled:text-muted';

  return <nav aria-label={label} className="flex flex-wrap items-center gap-1">
    <button
      type="button"
      aria-label="Previous page"
      disabled={page <= 1}
      onClick={() => onChange(Math.max(1, page - 1))}
      className={`${btnBase} border-control bg-paper enabled:hover:bg-soft`}
    >
      <Icon name="chevron" className="size-4 rotate-90" />
    </button>

    {items.map((item, idx) =>
      item === 'ellipsis' ? (
        <span key={`ellipsis-${idx}`} aria-hidden="true" className="inline-grid size-11 shrink-0 place-items-center text-sm font-semibold text-muted">
          …
        </span>
      ) : (
        <button
          key={item}
          type="button"
          aria-label={`Page ${item}`}
          aria-current={item === page ? 'page' : undefined}
          onClick={() => onChange(item)}
          className={`${btnBase} ${item === page ? 'border-control bg-primary text-on-primary' : 'border-control bg-paper enabled:hover:bg-soft'}`}
        >
          {item}
        </button>
      ),
    )}

    <button
      type="button"
      aria-label="Next page"
      disabled={page >= total}
      onClick={() => onChange(Math.min(total, page + 1))}
      className={`${btnBase} border-control bg-paper enabled:hover:bg-soft`}
    >
      <Icon name="chevron" className="size-4 -rotate-90" />
    </button>
  </nav>;
}
