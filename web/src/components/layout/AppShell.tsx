import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Button, Icon } from '../ui';
import { APP_NAME } from '../../brand';
import { useAuth } from '../../context/AuthContext';
import { usePreferences } from '../../hooks/usePreferences';
import type { NavItem } from './Navigation';
import Sidebar from './Sidebar';

const navItems: readonly NavItem[] = [
  { label: 'Dashboard', href: '/dashboard', icon: 'home' },
  { label: 'Transactions', href: '/transactions', icon: 'wallet' },
  { label: 'Commitments', href: '/commitments', icon: 'calendar' },
  { label: 'Plan', href: '/plan', icon: 'chart' },
  { label: 'Goals', href: '/goals', icon: 'target' },
  { label: 'Review', href: '/review', icon: 'check' },
  { label: 'Upload', href: '/upload', icon: 'upload' },
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'U';
  return parts.slice(0, 2).map(part => part[0]?.toUpperCase() ?? '').join('');
}

export default function AppShell() {
  const { dark, toggleTheme, sidebarCollapsed, toggleSidebar } = usePreferences();
  const { user, signOut } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 1024px)').matches : true,
  );
  const menuRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const onChange = (event: MediaQueryListEvent) => setIsDesktop(event.matches);
    setIsDesktop(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const displayName = user?.displayName || user?.email || 'Account';
  const initials = getInitials(displayName);

  useEffect(() => {
    if (!menuOpen) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setMenuOpen(false);
    }
    function onPointerDown(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) setMenuOpen(false);
    }
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [menuOpen]);

  async function handleSignOut() {
    setMenuOpen(false);
    await signOut();
    navigate('/signin', { replace: true });
  }

  const currentYear = new Date().getFullYear();

  return <div className="flex min-h-dvh flex-col bg-canvas text-ink">
    <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-40 focus:rounded-field focus:border focus:border-control focus:bg-paper focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-primary">
      Skip to main content
    </a>

    <header className="sticky top-0 z-40 border-b border-rule bg-paper">
      <div className="flex min-h-16 items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex items-center gap-3">
          <NavLink to="/dashboard" aria-label={`${APP_NAME}, go to dashboard`} className="inline-flex min-h-11 w-fit items-center gap-3 rounded-field">
            <span className="grid size-8 shrink-0 place-items-center rounded-field bg-primary text-on-primary">
              <Icon name="wallet" className="size-5" />
            </span>
            <span className="text-xl leading-none font-extrabold tracking-tight">{APP_NAME}</span>
          </NavLink>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <Button icon={dark ? 'sun' : 'moon'} aria-pressed={dark} aria-label={dark ? 'Dark' : 'Light'} onClick={toggleTheme}>
            <span className="hidden sm:inline">{dark ? 'Dark' : 'Light'}</span>
          </Button>

          <div ref={menuRef} className="relative">
            <Button variant="secondary" aria-expanded={menuOpen} aria-haspopup="menu" onClick={() => setMenuOpen(prev => !prev)}>
              <span className="grid size-6 shrink-0 place-items-center rounded-full bg-lilac text-xs font-extrabold text-primary" aria-hidden="true">{initials}</span>
              <span className="hidden sm:inline">{displayName}</span>
              <Icon name="chevron" className="size-4" />
            </Button>
            {menuOpen && <div role="menu" aria-label="Profile menu" className="motion-menu absolute end-0 top-full z-30 mt-2 w-52 origin-top-right rounded-panel border border-rule bg-paper p-2 shadow-panel">
              <div className="border-b border-rule px-3 py-2">
                <p className="text-sm font-bold text-ink">{displayName}</p>
                {user?.email && <p className="truncate text-xs text-muted">{user.email}</p>}
              </div>
              <button type="button" role="menuitem" onClick={() => void handleSignOut()} className="mt-1 flex min-h-11 w-full items-center gap-2 rounded-field px-3 text-start text-sm font-semibold text-danger hover:bg-pink">
                <Icon name="arrow" className="size-4" />
                Sign out
              </button>
            </div>}
          </div>
        </div>
      </div>
    </header>

    <div className="flex min-w-0 flex-1">
      <Sidebar
        items={navItems}
        collapsed={sidebarCollapsed}
        onToggle={toggleSidebar}
        onClose={() => { if (!sidebarCollapsed) toggleSidebar(); }}
      />

      <div
        inert={(isDesktop && !sidebarCollapsed) || undefined}
        className="flex min-w-0 flex-1 flex-col pb-20 lg:ps-16 lg:pb-0"
      >
        <main id="main-content" tabIndex={-1} className="motion-enter mx-auto w-full max-w-library flex-1 px-4 py-6 sm:px-6 sm:py-8">
          <Outlet />
        </main>
        <footer className="border-t border-rule bg-paper px-4 py-4 sm:px-6">
          <div className="mx-auto flex max-w-library flex-wrap items-center justify-between gap-2 text-sm text-muted">
            <span><strong className="text-ink">{APP_NAME}</strong> · {currentYear}</span>
            <NavLink to="/privacy" className="font-semibold text-primary underline underline-offset-4">Privacy &amp; data</NavLink>
          </div>
        </footer>
      </div>
    </div>

    <nav aria-label="Mobile navigation" className="fixed inset-x-0 bottom-0 z-20 grid auto-cols-fr grid-flow-col border-t border-rule bg-paper p-1 lg:hidden">
      {navItems.map(item => <NavLink key={item.href} to={item.href}
        className={({ isActive }) => `flex min-h-11 flex-col items-center justify-center gap-1 rounded-field px-2 py-1 text-center text-xs font-medium ${isActive ? 'bg-lilac font-bold text-primary' : 'text-muted hover:bg-soft hover:text-ink'}`}>
        <Icon name={item.icon} className="size-5" />
        <span>{item.label}</span>
      </NavLink>)}
    </nav>
  </div>;
}
