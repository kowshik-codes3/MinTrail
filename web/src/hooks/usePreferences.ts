import { useEffect, useState } from 'react';

const THEME_KEY = 'mintrail-theme';
const SIDEBAR_KEY = 'mintrail-sidebar-collapsed';

export function usePreferences() {
  const [dark, setDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem(THEME_KEY) === 'dark';
    } catch {
      return false;
    }
  });

  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SIDEBAR_KEY) === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    try {
      localStorage.setItem(THEME_KEY, dark ? 'dark' : 'light');
    } catch {
      // Ignore storage write errors (e.g. private browsing)
    }
  }, [dark]);

  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_KEY, String(sidebarCollapsed));
    } catch {
      // Ignore storage write errors
    }
  }, [sidebarCollapsed]);

  return {
    dark,
    toggleTheme: () => setDark(prev => !prev),
    sidebarCollapsed,
    toggleSidebar: () => setSidebarCollapsed(prev => !prev),
  };
}
