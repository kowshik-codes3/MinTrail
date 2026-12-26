import type { ReactNode } from 'react';

const paths = {
  wallet: <><path d="M19 8V6a2 2 0 0 0-2-2H6a3 3 0 0 0 0 6h13a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H6a3 3 0 0 1-3-3V7"/><path d="M21 13h-4a2 2 0 1 0 0 4h4"/></>,
  layers: <><path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 12 9 5 9-5M3 16l9 5 9-5"/></>,
  plus: <path d="M12 5v14M5 12h14"/>,
  arrow: <path d="M4 12h15m-6-6 6 6-6 6"/>,
  download: <path d="M12 3v12m-4-4 4 4 4-4M4 16v4h16v-4"/>,
  eye: <><path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="2.5"/></>,
  eyeOff: <><path d="m3 3 18 18M10 6a12 12 0 0 1 2-.2c6 0 10 6.2 10 6.2a14 14 0 0 1-3 3M6 8a16 16 0 0 0-4 4s4 6 10 6a11 11 0 0 0 4-1"/></>,
  edit: <path d="m14 6 4 4M4 20l1-5L16 4a2 2 0 0 1 3 0l1 1a2 2 0 0 1 0 3L9 19l-5 1Z"/>,
  trash: <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v6m4-6v6"/>,
  cursor: <path d="m5 3 14 9-7 1-3 7L5 3Z"/>,
  sliders: <path d="M4 6h16M4 12h16M4 18h16M8 4v4m8 2v4m-6 2v4"/>,
  bell: <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12a2 2 0 0 0 4 0"/>,
  rupee: <path d="M6 5h12M6 9h12M8 5c7 0 7 8 0 8H6l9 7"/>,
  check: <path d="m5 12 4 4L19 6"/>,
  clock: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>,
  info: <><circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/></>,
  alert: <><path d="m12 3 10 17H2L12 3Z"/><path d="M12 9v4m0 3h.01"/></>,
  chevron: <path d="m6 9 6 6 6-6"/>,
  briefcase: <><rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V4h8v3M3 12a19 19 0 0 0 18 0m-9 0v3"/></>,
  home: <path d="m3 10 9-7 9 7M5 9v12h14V9m-9 12v-6h4v6"/>,
  target: <><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/></>,
  close: <path d="m6 6 12 12M18 6 6 18"/>,
  search: <><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/></>,
  upload: <path d="M12 16V4m-4 4 4-4 4 4M4 15v5h16v-5"/>,
  moon: <path d="M20 15a8 8 0 0 1-11-11 8 8 0 1 0 11 11Z"/>,
  sun: <><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/></>,
  chart: <path d="M4 4v16h16M8 15v-3m4 3V8m4 7V5"/>,
  chat: <path d="M20 15a2 2 0 0 1-2 2H9l-5 4V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2Z"/>,
  menu: <path d="M4 6h16M4 12h16M4 18h16"/>,
  calendar: <><rect x="4" y="6" width="16" height="14" rx="2"/><path d="M8 3v6m8-6v6M4 11h16"/></>,
  google: <g stroke="none">
    <path className="fill-google-blue" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.07 5.07 0 0 1-2.2 3.33v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.11Z"/>
    <path className="fill-google-green" d="M12 23c2.97 0 5.46-.98 7.28-2.64l-3.56-2.77c-.98.66-2.24 1.06-3.72 1.06-2.87 0-5.3-1.94-6.17-4.54H2.15v2.85A11 11 0 0 0 12 23Z"/>
    <path className="fill-google-yellow" d="M5.83 14.1A6.61 6.61 0 0 1 5.49 12c0-.73.12-1.44.34-2.1V7.04H2.15a11 11 0 0 0 0 9.92l3.68-2.85Z"/>
    <path className="fill-google-red" d="M12 5.35c1.62 0 3.06.56 4.2 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1a11 11 0 0 0-9.85 6.04l3.68 2.85c.87-2.6 3.3-4.54 6.17-4.54Z"/>
  </g>,
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof paths;

export default function Icon({ name, className = 'size-4' }: { name: IconName; className?: string }) {
  return <svg aria-hidden="true" className={`shrink-0 ${className}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>;
}
