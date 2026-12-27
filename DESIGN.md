# Mintrail design rules

Read this before building or changing any screen. Reuse existing components. Do not invent new colours or styles.

**Source of truth:** the theme file with `@theme static` (Tailwind CSS v4). If this document and that file differ, the file wins. Rename "PaisaKit" to "Mintrail".

Tagline: "Follow your money to your goals". Users: salaried people in India.

## Style
Clean, calm and easy to scan. Vibrant teal. Flat cards, subtle borders, solid offset shadows, no gradients. Stroke width 2px.

## Colour tokens
Components use tokens only, never hex values.

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `--color-primary` | #0f766e | #5eead4 | Main buttons, links, active items |
| `--color-primary-hover` | #115e59 | #99f6e4 | Hover and pressed |
| `--color-on-primary` | #ffffff | #092725 | Text on primary |
| `--color-accent` | #54ffda | #54ffda | Highlights on dark panels. Not text on light backgrounds |
| `--color-accent-strong` | primary | primary | Accent text |
| `--color-lilac` | #bff9ef | #124740 | Selected navigation, icon tiles (mint despite the name) |
| `--color-canvas` | #f8fafc | #0b1220 | Page |
| `--color-paper` | #ffffff | #121d2e | Cards, header, sidebar |
| `--color-soft` | #f1f5f9 | #1b2a3e | Muted fills |
| `--color-rule` | #e2e8f0 | #2b3b51 | Borders, dividers, shadows |
| `--color-control` | #64748b | #8497b0 | Input and button borders |
| `--color-switch-on` | primary | #5eead4 | Checked switch track |
| `--color-switch-thumb` | on-primary | #092725 | Checked switch thumb |
| `--color-ink` | #0f172a | #f1f5f9 | Main text |
| `--color-muted` | #475569 | #b7c6d9 | Helper text |
| `--color-hero` | #084943 | #084943 | Feature panels |
| `--color-hero-title` | #ffffff | #ffffff | Panel heading |
| `--color-hero-copy` | #ccfbf1 | #ccfbf1 | Panel text |

## Status colours
Status colours stay separate from the brand colour. Always add an icon or a label.

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `--color-gain` | #15803d | #86efac | Success and credit |
| `--color-lime` | #dcfce7 | #153b30 | Success fill |
| `--color-warning` | #b45309 | #fdba74 | Near limit |
| `--color-yellow` | #fef3c7 | #462f20 | Warning fill |
| `--color-danger` | #b91c1c | #ff6b6b | Errors, over limit, delete |
| `--color-danger-hover` | #991b1b | #ff8a8a | Delete hover |
| `--color-on-danger` | #ffffff | #2e060c | Text on danger |
| `--color-pink` | #fee2e2 | #701a28 | Danger fill |
| `--color-info` | #1d4ed8 | #93c5fd | Information |
| `--color-blue` | #dbeafe | #183556 | Info fill |

## Category colours
Keep each category's colour the same everywhere.

| Category | Token | Light | Dark |
| --- | --- | --- | --- |
| Housing | `--color-chart-1` | #009688 | #25e9cc |
| Groceries | `--color-chart-2` | #2563eb | #579aff |
| Transport | `--color-chart-3` | #d16b0c | #ffc23f |
| Utilities | `--color-chart-4` | #c52278 | #ff69b1 |
| Dining | `--color-chart-5` | #7c3aed | #b992ff |
| Shopping | `--color-chart-6` | #58840e | #adf044 |
| Health | `--color-chart-7` | #dc2942 | #ff6474 |
| Other | `--color-chart-8` | #475569 | #cbd5e1 |

## Type and layout
- Font: Inter. Tabular numbers for amounts.
- Sizes: 12, 14, 16, 20, 24, 32 px.
- Spacing: 4, 8, 12, 16, 24, 32, 48 px.
- Radius: 8 px for controls, 12 px for cards.
- Works from 360 px wide to desktop. Touch targets at least 44 px.
- Web: sidebar on desktop, bottom bar on phones.

## Formats
- Money: `₹1,25,000.00`
- Date: `25 Dec 2026`, including inside date pickers
- Debit and credit: show a sign or label, not only colour

## Components
- **Buttons:** primary, secondary, ghost, danger, icon, Google. States: default, hover, pressed, focus, disabled, loading. One primary button per section.
- **Inputs:** visible label, helper or error text below.
- **Upload:** CSV, XLS, XLSX, PDF up to 10 MB. Show progress, success and failure.
- **Progress:** under 80% normal (primary), 80 to 100% near limit (warning), over 100% over limit (danger).
- **Goal card:** saved amount, target amount, percentage and estimated date range.
- **Charts:** label the axes, include a legend and tooltip. A single time series uses one colour.
- **Every data view:** loading, empty and error states.

## Accessibility
WCAG AA contrast, visible keyboard focus, and full keyboard use.

## Code rules
- Calculations happen in the backend. Screens only display results.
- No real financial data or secrets in sample props.

## Motion
Feel: smooth with a light bounce. Quick and never in the way.

### Timing and easing
Reuse these CSS variables everywhere (`web/src/index.css`):

| Variable | Value | Use |
| --- | --- | --- |
| `--motion-fast` | `120ms` | Press and hover |
| `--motion-medium` | `200ms` | Menus, tooltips, toasts, tabs |
| `--motion-slow` | `300ms` | Modals, sidebar, page changes |
| `--ease-bounce` | `cubic-bezier(0.34, 1.56, 0.64, 1)` | Springy feedback (buttons, standard modals) |
| `--ease-smooth` | `cubic-bezier(0.22, 1, 0.36, 1)` | Calm transitions (sidebar, menus, charts, errors) |

### Behaviour
- **Buttons:** shrink to `0.96` on press, spring back on release; slight lift on hover.
- **Menus & dropdowns:** fade and scale from `0.95`, anchored to the trigger button.
- **Modals:** fade the backdrop, spring the panel up; animate close too (smooth, no bounce, on delete confirmations).
- **Sidebar:** animate width smoothly, fade labels, no text wrapping or content jumping.
- **Toasts:** slide in and out.
- **Tabs & navigation:** active indicator slides between items.
- **Cards & pages:** short fade and rise on first load only.
- **Progress bars & charts:** animate smoothly to their values.

### Rules
- CSS and Tailwind only — no new packages.
- Prefer `transform` and `opacity`.
- No bounce on amounts, errors, or delete confirmations.
- Always respect `prefers-reduced-motion`.
- Never delay a click or block input while animating.
- Keep keyboard and focus behaviour intact.
