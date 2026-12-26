export const chartColors = ['bg-chart-1', 'bg-chart-2', 'bg-chart-3', 'bg-chart-4', 'bg-chart-5', 'bg-chart-6', 'bg-chart-7', 'bg-chart-8'] as const;
export type CategoryColor = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;

export default function CategoryChip({ label, color }: { label: string; color: CategoryColor }) {
  return <span className="inline-flex items-center gap-2 rounded-full border border-rule bg-soft px-2 py-1 text-xs font-semibold">
    <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${chartColors[color]}`} />{label}
  </span>;
}
