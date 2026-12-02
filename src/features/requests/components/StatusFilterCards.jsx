/** Canonical statusKey values. Firestore filters on these, not on the label. */
const STATUS_FILTERS = [
  { id: 'scoping', label: 'Scoping', countKey: 'scoping' },
  { id: 'wip', label: 'WIP', countKey: 'wip' },
  { id: 'on_hold', label: 'On Hold', countKey: 'on_hold' },
  { id: 'solved', label: 'Solved', countKey: 'solved' },
];

const chip =
  'inline-flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors';

export default function StatusFilterCards({ counts = {}, loading = false, selected = '', onSelect }) {
  return (
    <div role="group" aria-label="Filter by status" className="inline-flex shrink-0 items-center gap-1.5">
        {STATUS_FILTERS.map((filter) => {
          const active = selected === filter.id;
          const count = counts[filter.countKey];
          return (
            <button
              key={filter.id}
              type="button"
              aria-pressed={active}
              onClick={() => onSelect(active ? '' : filter.id)}
              className={`${chip} ${
                active
                  ? 'border-slate-800 bg-slate-800 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'
              }`}
            >
              {filter.label}
              <span className={`tabular-nums ${active ? 'text-white/75' : 'text-slate-400'}`}>
                {loading ? '–' : count ?? 0}
              </span>
            </button>
          );
        })}
    </div>
  );
}
