import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { fetchSearchSuggestions, type SearchChip, type SearchSuggestions, type TransactionSort } from '../../api/transactions';
import { getFirebaseAuth } from '../../lib/firebase';
import { SelectField, TextField } from '../forms';
import { Button, Icon } from '../ui';

const LEGACY_RECENT_KEY = 'mintrail_recent_searches';
const MAX_RECENT = 6;

function recentStorageKey(): string | null {
  const uid = getFirebaseAuth()?.currentUser?.uid;
  return uid ? `${LEGACY_RECENT_KEY}:${uid}` : null;
}

const SORT_OPTIONS: { value: TransactionSort; label: string }[] = [
  { value: 'relevance', label: 'Best match' },
  { value: 'date_desc', label: 'Newest first' },
  { value: 'date_asc', label: 'Oldest first' },
  { value: 'amount_desc', label: 'Highest amount' },
  { value: 'amount_asc', label: 'Lowest amount' },
];

function loadRecent(): string[] {
  try {
    // Drop legacy unscoped key so searches never leak across accounts on a shared browser.
    localStorage.removeItem(LEGACY_RECENT_KEY);
    const key = recentStorageKey();
    if (!key) return [];
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string').slice(0, MAX_RECENT) : [];
  } catch {
    return [];
  }
}

function saveRecent(items: string[]) {
  try {
    const key = recentStorageKey();
    if (!key) return;
    localStorage.setItem(key, JSON.stringify(items.slice(0, MAX_RECENT)));
  } catch {
    // ignore storage errors
  }
}

type SuggestionItem =
  | { kind: 'recent'; value: string }
  | { kind: 'payee'; value: string }
  | { kind: 'category'; value: string };

type TransactionSearchBarProps = {
  value: string;
  onChange: (value: string) => void;
  onSubmitQuery: (value: string) => void;
  onSelectPayee: (payee: string) => void;
  onSelectCategory: (category: string) => void;
  chips: SearchChip[];
  onRemoveChip: (key: string) => void;
  onClearAll: () => void;
  categories: string[];
  category: string;
  onCategoryChange: (value: string) => void;
  dateFrom: string;
  onDateFromChange: (value: string) => void;
  dateTo: string;
  onDateToChange: (value: string) => void;
  amountMin: string;
  onAmountMinChange: (value: string) => void;
  amountMax: string;
  onAmountMaxChange: (value: string) => void;
  recurring: boolean;
  onRecurringChange: (value: boolean) => void;
  sort: TransactionSort;
  onSortChange: (value: TransactionSort) => void;
};

export default function TransactionSearchBar({
  value,
  onChange,
  onSubmitQuery,
  onSelectPayee,
  onSelectCategory,
  chips,
  onRemoveChip,
  onClearAll,
  categories,
  category,
  onCategoryChange,
  dateFrom,
  onDateFromChange,
  dateTo,
  onDateToChange,
  amountMin,
  onAmountMinChange,
  amountMax,
  onAmountMaxChange,
  recurring,
  onRecurringChange,
  sort,
  onSortChange,
}: TransactionSearchBarProps) {
  const listboxId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [suggestions, setSuggestions] = useState<SearchSuggestions>({ payees: [], categories: [] });
  const [recent, setRecent] = useState<string[]>(() => loadRecent());

  useEffect(() => {
    function handleOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void fetchSearchSuggestions(value)
        .then(res => {
          if (!cancelled) setSuggestions(res);
        })
        .catch(() => {
          if (!cancelled) setSuggestions({ payees: [], categories: [] });
        });
    }, 180);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [value, open]);

  const items = useMemo<SuggestionItem[]>(() => {
    const out: SuggestionItem[] = [];
    if (!value.trim()) {
      for (const r of recent) out.push({ kind: 'recent', value: r });
    }
    for (const p of suggestions.payees) out.push({ kind: 'payee', value: p });
    for (const c of suggestions.categories) out.push({ kind: 'category', value: c });
    return out;
  }, [value, recent, suggestions]);

  function recordRecent(term: string) {
    const trimmed = term.trim();
    if (!trimmed) return;
    const next = [trimmed, ...recent.filter(item => item.toLowerCase() !== trimmed.toLowerCase())].slice(0, MAX_RECENT);
    setRecent(next);
    saveRecent(next);
  }

  function applySuggestion(item: SuggestionItem) {
    setOpen(false);
    setActiveIndex(-1);
    if (item.kind === 'recent') {
      recordRecent(item.value);
      onChange(item.value);
      onSubmitQuery(item.value);
    } else if (item.kind === 'payee') {
      recordRecent(item.value);
      onSelectPayee(item.value);
    } else {
      recordRecent(item.value);
      onSelectCategory(item.value);
    }
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Escape') {
      setOpen(false);
      setActiveIndex(-1);
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setOpen(true);
      if (items.length) setActiveIndex(prev => (prev + 1) % items.length);
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (items.length) setActiveIndex(prev => (prev <= 0 ? items.length - 1 : prev - 1));
      return;
    }
    if (event.key === 'Enter') {
      if (open && activeIndex >= 0 && items[activeIndex]) {
        event.preventDefault();
        applySuggestion(items[activeIndex]);
      } else if (value.trim()) {
        recordRecent(value);
        onSubmitQuery(value);
        setOpen(false);
      }
    }
  }

  const hasFilters = Boolean(dateFrom || dateTo || amountMin || amountMax || category !== 'All categories' || recurring);

  return (
    <div className="grid gap-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div ref={containerRef} className="relative flex-1">
          <TextField
            label="Search transactions"
            icon="search"
            type="search"
            role="combobox"
            aria-expanded={open && items.length > 0}
            aria-controls={listboxId}
            aria-autocomplete="list"
            placeholder='Try "swiggy last month", "above 2000 in November", or "food this week"'
            value={value}
            onFocus={() => setOpen(true)}
            onKeyDown={handleKeyDown}
            onChange={event => {
              onChange(event.target.value);
              setOpen(true);
              setActiveIndex(-1);
            }}
          />

          {open && (items.length > 0 || recent.length > 0) && (
            <div
              id={listboxId}
              role="listbox"
              aria-label="Search suggestions"
              className="absolute inset-x-0 top-full z-20 mt-1 max-h-72 overflow-y-auto rounded-field border border-rule bg-paper p-1.5 shadow-panel transition-[opacity,transform] duration-[var(--motion-medium)] ease-[var(--ease-smooth)]"
            >
              {items.length > 0 ? (
                <>
                  {!value.trim() && recent.length > 0 && (
                    <div className="flex items-center justify-between px-2.5 py-1">
                      <span className="text-xs font-bold text-muted uppercase">Recent searches</span>
                      <button
                        type="button"
                        onClick={() => {
                          setRecent([]);
                          saveRecent([]);
                        }}
                        className="text-xs font-semibold text-primary underline underline-offset-2"
                      >
                        Clear
                      </button>
                    </div>
                  )}
                  {items.map((item, idx) => {
                    const prev = items[idx - 1];
                    const showPayeeHeading = item.kind === 'payee' && prev?.kind !== 'payee';
                    const showCatHeading = item.kind === 'category' && prev?.kind !== 'category';
                    return (
                      <div key={`${item.kind}-${item.value}`}>
                        {showPayeeHeading && (
                          <p className="px-2.5 pt-2 pb-1 text-xs font-bold text-muted uppercase">Payees</p>
                        )}
                        {showCatHeading && (
                          <p className="px-2.5 pt-2 pb-1 text-xs font-bold text-muted uppercase">Categories</p>
                        )}
                        <button
                          type="button"
                          role="option"
                          aria-selected={idx === activeIndex}
                          onMouseDown={e => e.preventDefault()}
                          onClick={() => applySuggestion(item)}
                          className={`flex min-h-10 w-full items-center gap-2.5 rounded-field px-2.5 py-2 text-start text-sm font-medium transition-colors duration-[var(--motion-fast)] ${
                            idx === activeIndex ? 'bg-lilac text-ink' : 'hover:bg-soft'
                          }`}
                        >
                          <Icon
                            name={item.kind === 'recent' ? 'clock' : item.kind === 'payee' ? 'wallet' : 'layers'}
                            className="size-4 shrink-0 text-muted"
                          />
                          <span className="min-w-0 flex-1 truncate">{item.value}</span>
                          <span className="shrink-0 text-xs text-muted">
                            {item.kind === 'recent' ? 'Recent' : item.kind === 'payee' ? 'Payee' : 'Category'}
                          </span>
                        </button>
                      </div>
                    );
                  })}
                </>
              ) : null}
            </div>
          )}
        </div>

        <div className="flex items-end gap-2">
          <div className="w-40">
            <SelectField
              label="Sort by"
              options={SORT_OPTIONS.map(o => o.label)}
              value={SORT_OPTIONS.find(o => o.value === sort)?.label ?? 'Best match'}
              onChange={event => {
                const found = SORT_OPTIONS.find(o => o.label === event.target.value);
                if (found) onSortChange(found.value);
              }}
            />
          </div>
          <Button
            variant={filtersOpen || hasFilters ? 'primary' : 'secondary'}
            onClick={() => setFiltersOpen(prev => !prev)}
          >
            Filters{hasFilters ? ' •' : ''}
          </Button>
        </div>
      </div>

      {/* Parsed & active filter chips */}
      {chips.length > 0 && (
        <div className="flex flex-wrap items-center gap-2" aria-label="Active search filters">
          {chips.map(chip => (
            <button
              key={`${chip.key}-${chip.value}`}
              type="button"
              onClick={() => onRemoveChip(chip.key)}
              aria-label={`Remove ${chip.label}: ${chip.value}`}
              className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-rule bg-lilac px-3 py-1 text-xs font-bold text-ink transition-transform duration-[var(--motion-fast)] hover:border-primary active:scale-95"
            >
              <span className="text-muted">{chip.label}:</span>
              <span>{chip.value}</span>
              <Icon name="close" className="size-3.5" />
            </button>
          ))}
          <button
            type="button"
            onClick={onClearAll}
            className="text-xs font-semibold text-primary underline underline-offset-4"
          >
            Clear all
          </button>
        </div>
      )}

      {/* Collapsible explicit filters */}
      {filtersOpen && (
        <div className="grid gap-3 rounded-field border border-rule bg-canvas p-3 sm:grid-cols-2 lg:grid-cols-3">
          <TextField
            label="From date"
            type="date"
            value={dateFrom}
            onChange={e => onDateFromChange(e.target.value)}
          />
          <TextField
            label="To date"
            type="date"
            value={dateTo}
            onChange={e => onDateToChange(e.target.value)}
          />
          <SelectField
            label="Category"
            options={['All categories', ...categories]}
            value={category}
            onChange={e => onCategoryChange(e.target.value)}
          />
          <TextField
            label="Min amount (₹)"
            inputMode="decimal"
            placeholder="0"
            value={amountMin}
            onChange={e => onAmountMinChange(e.target.value)}
          />
          <TextField
            label="Max amount (₹)"
            inputMode="decimal"
            placeholder="Any"
            value={amountMax}
            onChange={e => onAmountMaxChange(e.target.value)}
          />
          <div className="flex items-end">
            <label className="flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-field border border-control bg-paper px-3 text-sm font-semibold">
              <input
                type="checkbox"
                checked={recurring}
                onChange={e => onRecurringChange(e.target.checked)}
                className="size-4 accent-primary"
              />
              Recurring / mandates only
            </label>
          </div>
        </div>
      )}
    </div>
  );
}
