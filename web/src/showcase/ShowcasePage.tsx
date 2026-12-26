import { useEffect, useState, type ReactNode } from 'react';
import { Badge, Button, FeedbackState, Icon, IconButton, Modal, Notice, Tooltip, type ButtonVariant } from '../components/ui';
import { ChoiceField, FileUpload, RangeField, SelectField, Switch, TextField, UploadState } from '../components/forms';
import { Navigation, Pagination, Tabs } from '../components/layout';
import { CategoryChip, FinanceCard, FinanceChart, Money, ProgressBar, TransactionRow, TransactionTable, type CategoryColor, type Transaction } from '../components/finance';
import { ChatBubble, ChatInput } from '../components/chat';
import LibrarySection from './LibrarySection';
import SignInPreview from './SignInPreview';
import Specimen from './Specimen';
import WalletArt from './WalletArt';
import { badgeSamples, buttons, buttonSizes, buttonStates, categories, categoryData, navItems, questions, salary, sampleExpense, sections, trend } from './mockData';
import { APP_NAME } from '../brand';
import { formatDate, sampleDate } from '../finance';

function Variant({ label, children }: { label: string; children: ReactNode }) {
  return <div className="grid min-w-0 content-start justify-items-start gap-2">
    <p className="text-sm font-medium text-muted first-letter:uppercase">{label}</p>
    {children}
  </div>;
}

function Brand() {
  return <a href="#top" aria-label={`${APP_NAME}, back to top`} className="inline-flex min-h-11 w-fit items-center gap-3 rounded-field">
    <span className="grid size-8 shrink-0 place-items-center rounded-field bg-primary text-on-primary"><Icon name="wallet" className="size-5" /></span>
    <span className="text-xl leading-none font-extrabold tracking-tight">{APP_NAME}</span>
  </a>;
}

export default function ShowcasePage() {
  const [dark, setDark] = useState(false);
  const [amount, setAmount] = useState(sampleExpense);
  const [category, setCategory] = useState<string>(categories[0]);
  const [query, setQuery] = useState('');
  const [date, setDate] = useState('2026-12-25');
  const [includeCredits, setIncludeCredits] = useState(true);
  const [view, setView] = useState('Monthly');
  const [budget, setBudget] = useState(82);
  const [hideAmounts, setHideAmounts] = useState(false);
  const [warningVisible, setWarningVisible] = useState(true);
  const [message, setMessage] = useState('');
  const [dialog, setDialog] = useState<'info' | 'delete' | 'sign-in' | null>(null);
  const [tab, setTab] = useState(0);
  const [dataState, setDataState] = useState(0);
  const [page, setPage] = useState(1);
  const [draft, setDraft] = useState('');
  const [sent, setSent] = useState('');
  const [reply, setReply] = useState('');
  const expense = Number(amount) || 0;
  const amountError = amount && (!Number.isFinite(Number(amount)) || expense <= 0) ? 'Enter an amount greater than zero.' : undefined;
  const expenseTitle = category === 'Housing' ? 'Monthly rent' : category;
  const activeDate = date ? new Date(`${date}T00:00:00Z`) : sampleDate(12, 25);
  const rows: Transaction[] = [
    { id: 'salary', title: 'Monthly salary', category: 'Salary', color: 0, date: sampleDate(12, 1), value: salary },
    ...(!amountError && expense > 0 ? [{ id: 'expense', title: expenseTitle, category, color: categories.indexOf(category as typeof categories[number]) as CategoryColor, date: activeDate, value: -expense }] : []),
    { id: 'metro', title: 'Metro recharge', category: 'Transport', color: 2, date: sampleDate(12, 19), value: -600 },
    { id: 'wifi', title: 'Broadband bill', category: 'Utilities', color: 3, date: sampleDate(12, 23), value: -999 },
  ];
  const matching = rows.filter(row => (includeCredits || row.value < 0) && `${row.title} ${row.category}`.toLowerCase().includes(query.trim().toLowerCase()));
  const filtered = matching.filter(row => tab === 0 || (tab === 1 ? row.value > 0 : row.value < 0));
  const spendingData = categoryData.map((item, index) => ({ ...item, value: (index === 0 ? 0 : item.value) + (item.label === category && !amountError ? expense : 0) }));
  const totalPages = Math.max(1, Math.ceil(filtered.length / 2));
  const currentPage = Math.min(page, totalPages);
  const pageRows = filtered.slice((currentPage - 1) * 2, currentPage * 2);

  useEffect(() => { document.documentElement.dataset.theme = dark ? 'dark' : 'light'; }, [dark]);
  useEffect(() => {
    if (!sent) return;
    const timer = window.setTimeout(() => setReply(questions.find(question => question.prompt === sent)?.answer ?? 'This is a UI demo, not a live assistant. Try a suggested question to see a sample answer.'), 780);
    return () => window.clearTimeout(timer);
  }, [sent]);

  function focusAmount() {
    document.getElementById('expense-amount')?.focus();
  }

  function exportExample() {
    const csv = `Transaction,Date,Category,Amount (INR)\n${filtered.map(row => `${row.title},${formatDate(row.date)},${row.category},${row.value.toFixed(2)}`).join('\n')}\n`;
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `${APP_NAME.toLowerCase().replace(/\s+/g, '-')}-sample.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setMessage('Sample transactions exported as CSV.');
  }

  const actionHandlers: Record<ButtonVariant, () => void> = {
    primary: focusAmount,
    secondary: () => {
      window.location.hash = 'finance';
      document.getElementById('finance-title')?.focus({ preventScroll: true });
    },
    ghost: exportExample,
    danger: () => setDialog('delete'),
    google: () => setDialog('sign-in'),
  };

  return <>
    <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-30 focus:rounded-field focus:border focus:border-control focus:bg-paper focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-primary">Skip to main content</a>
    <header id="top" className="border-b border-rule bg-paper">
      <div className="mx-auto flex min-h-16 max-w-library flex-wrap items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex items-center gap-4">
          <Brand />
          <div className="hidden items-center gap-4 sm:flex"><span className="h-5 w-px bg-rule" /><span className="text-sm font-semibold text-muted">Design system</span></div>
        </div>
        <div className="flex items-center gap-3">
          <span className="hidden items-center gap-2 rounded-full border border-rule bg-canvas px-3 py-1 text-xs font-semibold text-muted sm:inline-flex">Library v2.0</span>
          <Button icon={dark ? 'sun' : 'moon'} aria-pressed={dark} aria-label={dark ? 'Dark' : 'Light'} onClick={() => setDark(!dark)}>{dark ? 'Dark' : 'Light'}</Button>
        </div>
      </div>
    </header>

    <main id="main-content" tabIndex={-1} className="mx-auto max-w-library px-4 pt-6 pb-12 sm:px-6 sm:pt-8">
      <div className="relative isolate grid overflow-hidden rounded-panel bg-hero text-hero-title shadow-banner md:grid-cols-[1.25fr_1fr]">
        <div className="relative z-10 flex flex-col items-start justify-center px-6 pt-6 pb-3 sm:px-8 md:py-8 lg:px-12">
          <span className="inline-flex items-center gap-2 rounded-full bg-hero-accent px-3 py-1 text-xs font-bold tracking-wide text-art-ink uppercase">
            <Icon name="layers" className="size-3.5" /> Component showcase
          </span>
          <h1 className="mt-4 text-3xl leading-tight font-extrabold tracking-tight">Personal Finance<br /><span className="text-hero-accent">UI Library.</span></h1>
          <p className="mt-4 max-w-sm text-sm leading-relaxed font-medium text-hero-copy sm:text-base">Reusable UI elements for managing salary, spending and savings in India.</p>
          <p className="mt-4 text-sm font-semibold text-hero-copy">8 sections <span aria-hidden="true">·</span> Light &amp; dark <span aria-hidden="true">·</span> INR</p>
        </div>
        <div className="relative flex items-center justify-center overflow-hidden">
          <div aria-hidden="true" className="absolute inset-0 opacity-30 [background-image:radial-gradient(var(--color-hero-copy)_1px,transparent_1px)] [background-size:calc(var(--spacing)*5)_calc(var(--spacing)*5)] [mask-image:radial-gradient(ellipse_at_center,var(--color-hero-title),transparent_69%)]" />
          <WalletArt className="relative w-full max-w-64 px-4 sm:max-w-sm md:max-w-md" />
        </div>
      </div>

      <nav aria-label="Component sections" className="mt-6 mb-8 flex flex-wrap items-center gap-x-1 gap-y-1 rounded-panel border border-rule bg-paper p-2">
        <span className="px-2 text-sm font-bold text-ink">Jump to</span>
        {sections.map(({ id, number, title }) => <a key={id} href={`#${id}`} className="inline-flex min-h-11 items-center gap-2 rounded-field px-2 text-sm font-semibold text-muted hover:bg-soft hover:text-ink">
          <span className="rounded-full bg-lilac px-1.5 py-0.5 text-xs font-bold tabular-nums text-primary">{number}</span>{title}
        </a>)}
      </nav>

      <div className="grid gap-8 sm:gap-12">
        <LibrarySection {...sections[0]}>
          <div className="grid gap-4 lg:grid-cols-3">
            <div className="lg:col-span-2"><Specimen title="Button variants" meta="6 variants">
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                {buttons.map(({ variant, label, icon }) => <Variant key={variant} label={variant}>
                  <Button variant={variant} icon={icon} onClick={actionHandlers[variant]}>{label}</Button>
                </Variant>)}
                <Variant label="Icon"><IconButton label={hideAmounts ? 'Show amounts' : 'Hide amounts'} aria-pressed={hideAmounts} tone="accent" icon={hideAmounts ? 'eyeOff' : 'eye'} onClick={() => setHideAmounts(!hideAmounts)} /></Variant>
                <Variant label="Icon disabled"><IconButton label="Hide amounts unavailable" icon="eye" disabled /></Variant>
                <Variant label="Loading prop"><Button variant="secondary" loading>Loading…</Button></Variant>
              </div>
            </Specimen></div>
            <Specimen title="Button sizes" meta="3 sizes">
              <div className="flex flex-wrap items-end gap-4">
                {buttonSizes.map(size => <Variant key={size} label={size}><Button size={size} onClick={() => setMessage(`${size[0].toUpperCase()}${size.slice(1)} button activated.`)}>Action</Button></Variant>)}
              </div>
            </Specimen>
            <div className="lg:col-span-3"><Specimen title="Button states" meta="6 states">
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
                {buttonStates.map(state => <Variant key={state} label={state}><Button variant="primary" state={state} onClick={() => setMessage(`${state[0].toUpperCase()}${state.slice(1)} button activated.`)}>{state === 'loading' ? 'Saving…' : 'Save'}</Button></Variant>)}
              </div>
            </Specimen></div>
          </div>
        </LibrarySection>

        <LibrarySection {...sections[1]}>
          <div className="grid gap-4 lg:grid-cols-2">
            <Specimen title="Text and date fields" meta="6 variants">
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField label="Text" placeholder="e.g. Monthly rent" hint="A short description." />
                <TextField id="expense-amount" label="Amount" prefix="₹" type="number" inputMode="decimal" step="0.01" min="0.01" placeholder="Enter amount" value={amount} hint="Updates the sample expense." error={amountError || undefined} onChange={e => setAmount(e.target.value)} />
                <TextField label="Statement password" type="password" autoComplete="off" placeholder="Demo password" hint="Use a sample password only." />
                <TextField label="Search" icon="search" type="search" placeholder="Search transactions" value={query} hint="Filters the sample table." onChange={e => { setQuery(e.target.value); setPage(1); }} />
                <TextField label="Date picker" type="date" value={date} hint={formatDate(activeDate)} onChange={e => setDate(e.target.value)} />
                <TextField label="Error state" defaultValue="-" error="Enter a valid reference." readOnly />
                <TextField label="Disabled text" defaultValue="Read-only value" disabled hint="Cannot be edited right now." />
              </div>
            </Specimen>
            <Specimen title="Selection controls" meta="5 variants">
              <div className="grid gap-4">
                <SelectField label="Category select" options={categories} value={category} hint="Applied to the sample expense." onChange={e => setCategory(e.target.value)} />
                <SelectField label="Disabled select" options={categories} value={category} disabled error="Select is currently locked." onChange={() => {}} />
                <ChoiceField kind="checkbox" label="Checkbox" options={['Include credits']} selected={includeCredits ? ['Include credits'] : []} onChange={() => { setIncludeCredits(!includeCredits); setPage(1); }} />
                <ChoiceField kind="radio" label="Radio · Budget view" options={['Monthly', 'Quarterly']} selected={[view]} onChange={setView} />
                <Switch label="Hide amounts" checked={hideAmounts} onChange={setHideAmounts} />
                <Switch label="Auto-sync (disabled)" checked={false} disabled hint="Connect an account to enable." onChange={() => {}} error="Sync unavailable in preview." />
                <RangeField label="Slider · Budget used" value={budget} onChange={setBudget} hint="Updates the budget card preview." />
              </div>
            </Specimen>
          </div>
        </LibrarySection>

        <LibrarySection {...sections[2]}>
          <div className="grid gap-4 md:grid-cols-2">
            <Specimen title="Drag & drop zone" meta="Interactive"><FileUpload label="Drop a statement file here" /></Specimen>
            <Specimen title="File status" meta="3 variants">
              <div className="grid gap-3">
                <UploadState status={{ kind: 'progress', file: 'bank-statement.csv', percent: 64 }} />
                <UploadState status={{ kind: 'success', file: 'salary.xlsx', message: 'File is ready to preview.' }} />
                <UploadState status={{ kind: 'failure', file: 'statement.zip', message: 'Unsupported format. Choose a CSV, Excel or PDF file.' }} />
              </div>
            </Specimen>
          </div>
        </LibrarySection>

        <LibrarySection {...sections[3]}>
          <div className="grid gap-4 md:grid-cols-2">
            <Specimen title="Header & footer" meta="2 variants">
              <div className="grid gap-3">
                <div><p className="mb-2 text-sm font-semibold text-muted">Header</p><Navigation variant="header" items={navItems} label="Example header" current="#top" /></div>
                <div><p className="mb-2 text-sm font-semibold text-muted">Footer</p><Navigation variant="footer" items={navItems} label="Example footer" /></div>
              </div>
            </Specimen>
            <Specimen title="Sidebar" meta="2 variants">
              <div className="flex flex-wrap gap-6">
                <div><p className="mb-2 text-sm font-semibold text-muted">Expanded</p><Navigation variant="sidebar" items={navItems} label="Expanded sidebar" current="#cards" /></div>
                <div><p className="mb-2 text-sm font-semibold text-muted">Collapsed</p><Navigation variant="collapsed" items={navItems} label="Collapsed sidebar" current="#cards" /></div>
              </div>
            </Specimen>
            <Specimen title="Tabs & pagination" meta="2 variants">
              <div className="grid gap-3">
                <Tabs label="Transaction type" tabs={['All', 'Credits', 'Debits']} active={tab} onChange={index => { setTab(index); setPage(1); }}>{filtered.length} matching sample transactions</Tabs>
                <Pagination label="Pagination example" page={currentPage} total={totalPages} onChange={setPage} />
                <p className="text-sm text-muted">Page {currentPage} of {totalPages} · updates the transaction table.</p>
              </div>
            </Specimen>
            <Specimen title="Breadcrumbs & mobile bar" meta="2 variants">
              <div className="grid gap-3">
                <div><p className="mb-2 text-sm font-semibold text-muted">Breadcrumbs</p><Navigation variant="breadcrumbs" items={[navItems[0], navItems[2]]} label="Example breadcrumbs" current="#finance" /></div>
                <div><p className="mb-2 text-sm font-semibold text-muted">Mobile bottom bar</p><Navigation variant="bottom" items={navItems} label="Example mobile navigation" current="#finance" /></div>
              </div>
            </Specimen>
          </div>
        </LibrarySection>

        <LibrarySection {...sections[4]}>
          <div className="grid gap-4 md:grid-cols-2">
            <Specimen title="Stat card" meta="Income"><FinanceCard variant="stat" title="Net salary" amount={salary} detail="Monthly take-home pay" hidden={hideAmounts} /></Specimen>
            <Specimen title="Goal card" meta="Amount + date range"><FinanceCard variant="goal" title="Emergency fund" amount={75000} target={125000} start={sampleDate(1, 1)} end={sampleDate(12, 25)} hidden={hideAmounts} /></Specimen>
            <Specimen title="Budget card" meta={view}>
              <FinanceCard variant="budget" title="Dining budget" amount={budget * (view === 'Monthly' ? 60 : 180)} limit={view === 'Monthly' ? 6000 : 18000} category={view} hidden={hideAmounts} />
            </Specimen>
            <Specimen title="Subscription / EMI card" meta="2 variants">
              <div className="grid gap-3 sm:grid-cols-2">
                <FinanceCard variant="recurring" kind="Subscription" title="Music subscription" amount={149} due={sampleDate(12, 25)} hidden={hideAmounts} />
                <FinanceCard variant="recurring" kind="EMI" title="Laptop EMI" amount={2500} due={sampleDate(12, 28)} hidden={hideAmounts} />
              </div>
            </Specimen>
            <div className="md:col-span-2"><Specimen title="Card states" meta="Loading / empty / error">
              <div className="grid gap-3 md:grid-cols-3">
                <FinanceCard variant="stat" title="Net salary" amount={0} detail="" loading />
                <FinanceCard variant="stat" title="Bonus" amount={0} detail="" empty="No bonus recorded yet." />
                <FinanceCard variant="stat" title="Tax estimate" amount={0} detail="" error="Sample error loading card." onRetry={() => setMessage('Retry complete.')} />
              </div>
            </Specimen></div>
          </div>
        </LibrarySection>

        <LibrarySection {...sections[5]}>
          <div className="grid gap-4 md:grid-cols-2">
            <Specimen title="Transaction row" meta="Credit / debit">
              <div className="grid gap-3">
                <TransactionRow title="Monthly salary" detail={`Credit · ${formatDate(sampleDate(12, 1))}`} amount={salary} icon="briefcase" hidden={hideAmounts} />
                {expense > 0 && !amountError
                  ? <TransactionRow title={expenseTitle} detail={`Debit · ${formatDate(activeDate)}`} amount={-expense} icon={category === 'Housing' ? 'home' : 'wallet'} hidden={hideAmounts} />
                  : <div className="rounded-field border border-rule bg-canvas p-3 text-sm text-muted">Enter a positive amount to preview an expense.</div>}
              </div>
            </Specimen>
            <Specimen title="Amount & category chip" meta="INR · 8 categories">
              <div className="grid gap-4">
                <div className="flex flex-wrap gap-4">
                  <Variant label="Credit"><Money value={salary} signed hidden={hideAmounts} className="text-gain" /></Variant>
                  <Variant label="Debit"><Money value={-18500} signed hidden={hideAmounts} /></Variant>
                  <Variant label="Masked"><Money value={salary} hidden /></Variant>
                </div>
                <div className="flex flex-wrap gap-2">{categoryData.map(item => <CategoryChip key={item.label} label={item.label} color={item.color} />)}</div>
              </div>
            </Specimen>
            <div className="md:col-span-2"><Specimen title="Transaction table" meta={`Page ${currentPage} of ${totalPages}`}>
              <div className="mb-4"><Tabs label="Data view state" tabs={['Loaded', 'Loading', 'Empty', 'Error']} active={dataState} onChange={setDataState}>Showing {['loaded', 'loading', 'empty', 'error'][dataState]} state for table and charts below.</Tabs></div>
              <TransactionTable rows={dataState === 2 ? [] : pageRows} hidden={hideAmounts} loading={dataState === 1} error={dataState === 3 ? 'Sample error loading transactions.' : undefined} onRetry={() => setDataState(0)} />
              {dataState === 0 && <div className="mt-4"><Pagination label="Transaction table pages" page={currentPage} total={totalPages} onChange={setPage} /></div>}
            </Specimen></div>
            <Specimen title="Progress bar" meta="3 variants">
              <div className="grid gap-4">
                <ProgressBar label="Normal" value={45} />
                <ProgressBar label="Near limit" value={85} status="near" />
                <ProgressBar label="Over limit" value={112} status="over" />
              </div>
            </Specimen>
            {([{ title: 'Donut chart', variant: 'donut', data: spendingData }, { title: 'Bar chart', variant: 'bar', data: spendingData }, { title: 'Line chart', variant: 'line', data: trend }] as const).map(chart =>
              <Specimen key={chart.variant} title={chart.title} meta="Legend + tooltip"><FinanceChart {...chart} data={dataState === 2 ? [] : chart.data} hidden={hideAmounts} loading={dataState === 1} error={dataState === 3 ? 'Sample error loading chart.' : undefined} onRetry={() => setDataState(0)} /></Specimen>
            )}
          </div>
        </LibrarySection>

        <LibrarySection {...sections[6]}>
          <div className="grid gap-4 md:grid-cols-2">
            <Specimen title="Alert banner & badges" meta="Status variants">
              <div className="grid gap-3">
                <div className="flex flex-wrap gap-2">{badgeSamples.map(({ label, text, ...props }) => <Variant key={label} label={label}><Badge {...props}>{text}</Badge></Variant>)}</div>
                <Notice tone="info" title="Info · Statement processing" message="File previews run in this browser." />
                <Notice tone="success" title="Success · Goal updated" message="Your sample contribution has been added." />
                {warningVisible ? <Notice tone="warning" title="Warning · Budget reminder" message="Check how much of your allowance is left this month." onDismiss={() => setWarningVisible(false)} /> : <Button onClick={() => setWarningVisible(true)}>Restore warning</Button>}
                <Notice tone="danger" title="Error · Statement not read" message="Check the file format and try again." />
              </div>
            </Specimen>
            <Specimen title="Overlays" meta="4 variants">
              <div className="flex flex-wrap gap-4">
                <Variant label="Toast"><Button onClick={() => setMessage('Your sample preference was saved for this preview.')}>Show toast</Button></Variant>
                <Variant label="Modal"><Button onClick={() => setDialog('info')}>Open modal</Button></Variant>
                <Variant label="Confirm delete"><Button variant="danger" onClick={() => setDialog('delete')}>Confirm delete</Button></Variant>
                <Variant label="Tooltip"><Tooltip label="About charges" text="A charge can be a fee, a subscription or a scheduled loan payment." /></Variant>
              </div>
            </Specimen>
            <Specimen title="Loading states" meta="Skeleton + spinner"><div className="grid gap-3"><Variant label="Skeleton"><div className="w-full"><FeedbackState variant="skeleton" title="Loading transaction placeholder" /></div></Variant><Variant label="Spinner"><FeedbackState variant="spinner" title="Loading sample data…" /></Variant></div></Specimen>
            <Specimen title="Empty & error states" meta="2 variants">
              <div className="grid gap-3">
                <FeedbackState variant="empty" title="Empty state · No transactions" description="Matching transactions will appear here." action={{ label: 'Clear search', onClick: () => { setQuery(''); setMessage('Sample search cleared.'); } }} />
                <FeedbackState variant="error" title="Error state · Couldn’t load data" description="This is a sample error, not a live connection." action={{ label: 'Retry', onClick: () => setMessage('Retry complete. Sample data is available.') }} />
              </div>
            </Specimen>
          </div>
        </LibrarySection>

        <LibrarySection {...sections[7]}>
          <div className="grid gap-4 md:grid-cols-2">
            <Specimen title="Message bubbles" meta="User + assistant">
              <div className="grid gap-4" aria-live="polite">
                <ChatBubble role="user">{sent || 'How can I start saving after payday?'}</ChatBubble>
                <ChatBubble role="assistant" typing={Boolean(sent && !reply)}>{sent ? reply || 'Typing…' : 'Set aside a small amount as soon as your salary arrives. Start with a target you can repeat every month.'}</ChatBubble>
              </div>
            </Specimen>
            <Specimen title="Input bar & suggestions" meta="Local demo">
              <div className="grid gap-4">
                <div className="flex flex-wrap gap-2" aria-label="Suggested questions">
                  {questions.map(item => <Button key={item.prompt} size="small" onClick={() => setDraft(item.prompt)}>{item.prompt}</Button>)}
                </div>
                <ChatInput value={draft} onChange={setDraft} busy={Boolean(sent && !reply)} onSend={() => { const value = draft.trim(); if (!value) return; if (value !== sent) { setReply(''); setSent(value); } setDraft(''); }} />
                <p className="text-sm text-muted">Uses canned replies. No AI service is connected.</p>
              </div>
            </Specimen>
            <Specimen title="Typing indicator" meta="Preview"><ChatBubble role="assistant" typing>Typing…</ChatBubble></Specimen>
          </div>
        </LibrarySection>
      </div>

      <footer className="mt-12 flex flex-wrap items-center justify-between gap-3 border-t border-rule pt-4">
        <p className="text-sm text-muted"><strong className="text-ink">{APP_NAME}</strong> · Sample data only. Changes reset on refresh.</p>
        <a href="#top" className="inline-flex min-h-11 items-center gap-2 rounded-field px-2 text-sm font-bold text-accent-strong hover:bg-paper">Back to top <span aria-hidden="true">↑</span></a>
      </footer>
    </main>
    <div aria-live="polite" className="fixed inset-x-4 bottom-4 z-20 ms-auto max-w-sm">
      {message && <Notice tone="success" title="Toast · Preview action" message={message} onDismiss={() => setMessage('')} />}
    </div>
    <SignInPreview open={dialog === 'sign-in'} onClose={() => setDialog(null)} />
    <Modal open={dialog === 'info' || dialog === 'delete'} onClose={() => setDialog(null)} title={dialog === 'delete' ? 'Delete the sample expense?' : 'About this preview'}
      description={dialog === 'delete' ? 'This removes the sample expense from the preview. Enter an amount to add it back.' : `${APP_NAME} shows individual finance UI elements with example data. Nothing is saved to an account.`}
      confirm={dialog === 'delete' ? { label: 'Delete expense', danger: true, onClick: () => { setAmount(''); setMessage('Sample expense deleted.'); } } : undefined} />
  </>;
}
