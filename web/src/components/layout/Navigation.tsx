import Icon, { type IconName } from '../ui/Icon';

export type NavItem = { label: string; href: string; icon: IconName };

type NavigationProps = { variant: 'header' | 'footer' | 'sidebar' | 'collapsed' | 'bottom' | 'breadcrumbs'; items: readonly NavItem[]; label: string; current?: string; currentType?: 'page' | 'location' };
const layout = {
  header: 'flex flex-wrap items-center justify-between',
  footer: 'flex flex-wrap items-center border-t border-rule',
  sidebar: 'grid w-fit',
  collapsed: 'grid w-fit',
  bottom: 'grid grid-flow-col auto-cols-fr border-t border-rule',
  breadcrumbs: 'flex flex-wrap items-center',
};

export default function Navigation({ variant, items, label, current, currentType = 'page' }: NavigationProps) {
  return <nav aria-label={label} className={`min-w-0 gap-1 rounded-field bg-canvas p-1 ${layout[variant]}`}>
    {items.map((item, i) => <div key={item.href} className="flex min-w-0 items-center">
      {variant === 'breadcrumbs' && i > 0 && <span aria-hidden="true" className="text-muted">/</span>}
      <a href={item.href} aria-label={item.label} title={variant === 'collapsed' ? item.label : undefined} aria-current={current === item.href ? currentType : undefined}
        className={`flex min-h-11 min-w-11 items-center gap-2 rounded-field px-2 text-sm font-medium hover:bg-soft ${variant === 'bottom' ? 'w-full flex-col justify-center gap-1 py-1 text-center' : ''} ${current === item.href ? 'bg-lilac font-bold text-primary underline underline-offset-4' : ''}`}>
        {variant !== 'breadcrumbs' && variant !== 'footer' && <Icon name={item.icon} />}
        {variant !== 'collapsed' && item.label}
      </a>
    </div>)}
  </nav>;
}
