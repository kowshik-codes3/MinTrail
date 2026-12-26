import type { ButtonSize, ButtonState, ButtonVariant, IconName } from '../components/ui';
import type { CategoryColor, ChartPoint } from '../components/finance';
import type { NavItem } from '../components/layout';
import type { LibrarySectionProps } from './LibrarySection';

export const sections = [
  { id: 'buttons', number: '01', title: 'Buttons', description: 'Actions for the things people do most.', icon: 'cursor', color: 'lilac' },
  { id: 'inputs', number: '02', title: 'Inputs', description: 'Fields for entering amounts, dates and preferences.', icon: 'sliders', color: 'blue' },
  { id: 'upload', number: '03', title: 'File upload', description: 'Statement selection and file-reading states.', icon: 'upload', color: 'lime' },
  { id: 'navigation', number: '04', title: 'Navigation', description: 'Wayfinding elements for large and small screens.', icon: 'menu', color: 'lilac' },
  { id: 'cards', number: '05', title: 'Cards', description: 'Standalone summaries for salary, budgets and upcoming bills.', icon: 'wallet', color: 'lime' },
  { id: 'finance', number: '06', title: 'Data display', description: 'Transactions, category colours and chart styles.', icon: 'chart', color: 'blue' },
  { id: 'feedback', number: '07', title: 'Feedback', description: 'Show what happened or what to do next.', icon: 'bell', color: 'pink' },
  { id: 'chat', number: '08', title: 'Chat', description: 'Interface elements for a future finance assistant.', icon: 'chat', color: 'lilac' },
] satisfies Omit<LibrarySectionProps, 'children'>[];

export const buttons: { variant: ButtonVariant; label: string; icon: IconName }[] = [
  { variant: 'primary', label: 'Add expense', icon: 'plus' },
  { variant: 'secondary', label: 'View details', icon: 'arrow' },
  { variant: 'ghost', label: 'Export CSV', icon: 'download' },
  { variant: 'danger', label: 'Delete expense', icon: 'trash' },
  { variant: 'google', label: 'Sign in with Google', icon: 'info' },
];
export const buttonSizes: ButtonSize[] = ['small', 'medium', 'large'];
export const buttonStates: ButtonState[] = ['default', 'hover', 'pressed', 'focus', 'disabled', 'loading'];

export const badgeSamples = [
  { tone: 'success', text: 'Received', icon: 'check', label: 'Success' },
  { tone: 'pending', text: 'Pending', icon: 'clock', label: 'Pending' },
  { tone: 'info', text: 'Scheduled', icon: 'info', label: 'Info' },
  { tone: 'danger', text: 'Overdue', icon: 'alert', label: 'Danger' },
  { tone: 'category', text: 'Salary', label: 'Category' },
] as const;

export const categories = ['Housing', 'Groceries', 'Transport', 'Utilities', 'Dining', 'Shopping', 'Health', 'Other'] as const;
export const categoryValues = [18500, 6800, 4100, 3700, 5900, 4500, 2100, 1800];
export const categoryData: ChartPoint[] = categories.map((label, i) => ({ label, value: categoryValues[i], color: i as CategoryColor }));
export const trend: ChartPoint[] = ['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].map((label, i) => ({ label, value: [12000, 16500, 14700, 21200, 19800, 25000][i], color: i as CategoryColor }));
export const salary = 125000;
export const sampleExpense = '18500';
export const navItems: NavItem[] = [{ label: 'Overview', href: '#top', icon: 'home' }, { label: 'Cards', href: '#cards', icon: 'wallet' }, { label: 'Data', href: '#finance', icon: 'chart' }];
export const questions = [
  { prompt: 'How do I start an emergency fund?', answer: 'Start with a small, regular transfer after payday. Build toward three to six months of essential expenses over time.' },
  { prompt: 'How can I track monthly spending?', answer: 'Group expenses by category and compare each total with its budget. Start with recurring costs like rent and bills.' },
  { prompt: 'What is an EMI?', answer: 'An equated monthly instalment (EMI) is the regular payment you make toward a loan, typically covering principal and interest.' },
];
