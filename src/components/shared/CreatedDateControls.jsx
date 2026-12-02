import { ArrowDownIcon, ArrowUpIcon, CalendarDaysIcon, ChevronDownIcon, XMarkIcon } from '@heroicons/react/24/outline';

const YEARS_SHOWN = 5;

const MONTHS = Array.from({ length: 12 }, (_, i) => ({
  value: String(i + 1).padStart(2, '0'),
  label: new Date(2000, i, 1).toLocaleDateString(undefined, { month: 'long' }),
}));

const SORTS = [
  { value: 'desc', label: 'Newest', icon: <ArrowDownIcon className="h-3.5 w-3.5" aria-hidden="true" /> },
  { value: 'asc', label: 'Oldest', icon: <ArrowUpIcon className="h-3.5 w-3.5" aria-hidden="true" /> },
];

function PlainSelect({ label, value, onChange, children }) {
  return (
    <span className="relative flex h-full items-center">
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={label}
        className="h-full cursor-pointer appearance-none bg-transparent pl-2 pr-7 text-sm font-medium text-slate-700 focus:outline-none"
      >
        {children}
      </select>
      <ChevronDownIcon className="pointer-events-none absolute right-2 h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
    </span>
  );
}

/**
 * Filter by the year, or year and month, a request was created ('YYYY' or 'YYYY-MM'),
 * and choose newest or oldest first.
 */
export default function CreatedDateControls({ month, onMonthChange, sort, onSortChange, dense = false }) {
  const now = new Date();
  const thisYear = now.getFullYear();
  const [year = '', monthPart = ''] = String(month || '').split('-');
  const years = Array.from({ length: YEARS_SHOWN }, (_, i) => String(thisYear - i));
  if (year && !years.includes(year)) years.push(year);
  const isFuture = (y, m) => Number(y) === thisYear && Number(m) > now.getMonth() + 1;

  const changeYear = (nextYear) => {
    if (!nextYear) return onMonthChange('');
    const keepMonth = monthPart && !isFuture(nextYear, monthPart);
    onMonthChange(keepMonth ? `${nextYear}-${monthPart}` : nextYear);
  };
  const changeMonth = (nextMonth) => {
    const base = year || String(thisYear);
    onMonthChange(nextMonth ? `${base}-${nextMonth}` : year);
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="inline-flex h-9 items-center rounded-xl border border-slate-200 bg-white transition-shadow focus-within:border-amber-500 focus-within:ring-2 focus-within:ring-amber-500/40">
        <CalendarDaysIcon className="ml-3 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
        <PlainSelect label="Year created" value={year} onChange={changeYear}>
          <option value="">Any year</option>
          {years.map((y) => (
            <option key={y} value={y}>{y}</option>
          ))}
        </PlainSelect>
        <span className="h-5 w-px bg-slate-200" aria-hidden="true" />
        <PlainSelect label="Month created" value={monthPart} onChange={changeMonth}>
          <option value="">All months</option>
          {MONTHS.map((m) => (
            <option key={m.value} value={m.value} disabled={isFuture(year || thisYear, m.value)}>
              {m.label}
            </option>
          ))}
        </PlainSelect>
        {month && (
          <button
            type="button"
            onClick={() => onMonthChange('')}
            aria-label="Clear date created"
            className="mr-1.5 rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <XMarkIcon className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      <div role="group" aria-label="Sort by date created" className="inline-flex h-9 items-center rounded-xl border border-slate-200 bg-white p-0.5">
        {SORTS.map(({ value, label, icon }) => {
          const active = sort === value;
          return (
            <button
              key={value}
              type="button"
              onClick={() => onSortChange(value)}
              aria-pressed={active}
              className={`inline-flex h-full items-center gap-1.5 rounded-lg text-xs font-semibold transition-colors ${
                dense ? 'px-2' : 'px-3'
              } ${active ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-50'}`}
            >
              {icon}
              <span className={dense ? 'sr-only' : ''}>{label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
