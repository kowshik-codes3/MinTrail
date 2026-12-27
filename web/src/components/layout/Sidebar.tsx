import { useEffect } from 'react';
import { NavLink } from 'react-router-dom';
import { Icon, IconButton } from '../ui';
import type { NavItem } from './Navigation';

type SidebarProps = {
  items: readonly NavItem[];
  collapsed: boolean;
  onToggle: () => void;
  onClose: () => void;
};

export default function Sidebar({ items, collapsed, onToggle, onClose }: SidebarProps) {
  useEffect(() => {
    if (collapsed) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [collapsed, onClose]);

  return <>
    {/* Backdrop blocking interaction with main content when expanded */}
    <div
      aria-hidden="true"
      onClick={onClose}
      className={`fixed inset-x-0 top-16 bottom-0 z-20 hidden bg-art-ink/35 transition-opacity duration-[var(--motion-medium)] ease-[var(--ease-smooth)] lg:block ${collapsed ? 'pointer-events-none opacity-0' : 'pointer-events-auto opacity-100'}`}
    />

    <aside
      aria-label="Sidebar navigation"
      className={`fixed start-0 top-16 bottom-0 z-30 hidden flex-col overflow-hidden border-e border-rule bg-paper shadow-panel transition-[width] duration-[var(--motion-slow)] ease-[var(--ease-smooth)] lg:flex ${collapsed ? 'w-16' : 'w-60'}`}
    >
      <div className="flex w-60 flex-1 flex-col overflow-y-auto">
        <nav aria-label="Primary navigation" className="flex flex-1 flex-col gap-1 p-2">
          {items.map(item => <NavLink
            key={item.href}
            to={item.href}
            onClick={() => { if (!collapsed) onClose(); }}
            title={collapsed ? item.label : undefined}
            aria-label={collapsed ? item.label : undefined}
            className={({ isActive }) => `flex min-h-11 items-center gap-3 rounded-field ps-3.5 pe-3 text-sm font-medium whitespace-nowrap transition-colors duration-[var(--motion-medium)] ${isActive ? 'bg-lilac font-bold text-primary' : 'text-ink hover:bg-soft'}`}
          >
            <Icon name={item.icon} className="size-5 shrink-0" />
            <span className={`transition-[opacity,transform] duration-[var(--motion-medium)] ease-[var(--ease-smooth)] ${collapsed ? 'pointer-events-none -translate-x-2 opacity-0' : 'translate-x-0 opacity-100'}`}>
              {item.label}
            </span>
          </NavLink>)}
        </nav>
      </div>

      <div className="flex shrink-0 justify-end border-t border-rule bg-paper p-2 pe-2.5">
        <IconButton
          icon="chevron"
          label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-expanded={!collapsed}
          onClick={onToggle}
          className={`transition-transform duration-[var(--motion-slow)] ease-[var(--ease-smooth)] ${collapsed ? '-rotate-90' : 'rotate-90'}`}
        />
      </div>
    </aside>
  </>;
}
