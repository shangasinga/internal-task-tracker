import { CalendarDaysIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { currentMonth } from '../../utils/dateUtils';

/** Filter by the month a request was created, and choose newest or oldest first. */
export default function CreatedDateControls({ month, onMonthChange, sort, onSortChange }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <label className="relative flex items-center">
        <CalendarDaysIcon className="pointer-events-none absolute left-3 h-4 w-4 text-slate-400" aria-hidden="true" />
        <span className="sr-only">Created in month</span>
        <input
          type="month"
          value={month}
          max={currentMonth()}
          onChange={(e) => onMonthChange(e.target.value)}
          aria-label="Created in month"
          className={`form-input !pl-9 w-[11.5rem] ${month ? '!pr-8' : ''}`}
        />
        {month && (
          <button
            type="button"
            onClick={() => onMonthChange('')}
            aria-label="Clear created month"
            className="absolute right-2 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <XMarkIcon className="h-4 w-4" />
          </button>
        )}
      </label>
      <select
        value={sort}
        onChange={(e) => onSortChange(e.target.value)}
        aria-label="Sort by date created"
        className="form-input w-auto"
      >
        <option value="desc">Newest first</option>
        <option value="asc">Oldest first</option>
      </select>
    </div>
  );
}
