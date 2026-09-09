import { MagnifyingGlassIcon } from '@heroicons/react/24/outline';

export default function TableToolbar({ title, subtitle, searchValue, onSearchChange, searchPlaceholder = 'Search…', children }) {
  return (
    <div className="table-toolbar">
      <div className="min-w-0">
        {title && <h2 className="text-base font-semibold text-slate-900">{title}</h2>}
        {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
      </div>
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full sm:w-auto">
        {children}
        {onSearchChange && (
          <div className="relative w-full sm:w-64">
            <MagnifyingGlassIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="search"
              value={searchValue}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={searchPlaceholder}
              className="form-input pl-9 py-2 w-full"
            />
          </div>
        )}
      </div>
    </div>
  );
}
