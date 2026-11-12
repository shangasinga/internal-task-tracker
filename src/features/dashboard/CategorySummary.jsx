import { useDeferredValue, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { doc, getDoc } from 'firebase/firestore';
import { MagnifyingGlassIcon, TagIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { db } from '../../../firebaseConfig';
import { usePermissions } from '../../hooks/usePermissions';
import { UNCATEGORIZED_LABEL, UNCATEGORIZED_TAG } from '../../lib/categoryTag';

const STATUS_LABELS = {
  scoping: 'Scoping',
  wip: 'WIP',
  on_hold: 'On Hold',
  deferred: 'Deferred',
  solved: 'Solved',
  closed: 'Closed',
};

const STATUS_STYLES = {
  scoping: 'bg-sky-50 text-sky-700 border-sky-100',
  wip: 'bg-amber-50 text-amber-800 border-amber-100',
  on_hold: 'bg-orange-50 text-orange-700 border-orange-100',
  deferred: 'bg-slate-100 text-slate-600 border-slate-200',
  solved: 'bg-emerald-50 text-emerald-700 border-emerald-100',
  closed: 'bg-slate-100 text-slate-700 border-slate-200',
};

const PAGE_SIZE = 12;

async function fetchCategorySummary() {
  const snap = await getDoc(doc(db, 'metrics', 'categories'));
  return snap.exists() ? snap.data() : null;
}

function personLabel(email) {
  if (!email || email === 'unassigned') return 'Unassigned';
  return email.split('@')[0];
}

function TagChip({ tag }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] text-slate-500">
      <TagIcon className="h-3 w-3" aria-hidden="true" />
      {tag}
    </span>
  );
}

export default function CategorySummary() {
  const { isAdmin, loading } = usePermissions();
  const [category, setCategory] = useState('all');
  const [status, setStatus] = useState('all');
  const [assignee, setAssignee] = useState('all');
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(PAGE_SIZE);
  const search = useDeferredValue(query.trim().toLowerCase());

  const { data, isLoading } = useQuery({
    queryKey: ['categorySummary'],
    queryFn: fetchCategorySummary,
    enabled: isAdmin,
    staleTime: 5 * 60 * 1000,
  });

  const byCategory = useMemo(() => data?.byCategory || {}, [data]);
  const categories = useMemo(
    () =>
      Object.entries(byCategory)
        .filter(([tag]) => tag !== UNCATEGORIZED_TAG)
        .sort(([, a], [, b]) => Number(b?.count || 0) - Number(a?.count || 0)),
    [byCategory]
  );
  const statuses = useMemo(() => Object.keys(data?.byStatus || {}), [data]);
  const assignees = useMemo(
    () => Object.keys(data?.byAssignee || {}).sort((a, b) => personLabel(a).localeCompare(personLabel(b))),
    [data]
  );

  const rows = useMemo(
    () =>
      (Array.isArray(data?.rows) ? data.rows : []).map((row) => {
        const name = row.categoryTag === UNCATEGORIZED_TAG ? UNCATEGORIZED_LABEL : row.categoryName || row.categoryTag;
        return {
          ...row,
          name,
          count: Number(row.count || 0),
          haystack: [name, row.categoryTag, STATUS_LABELS[row.status] || row.status, row.assignee, personLabel(row.assignee)]
            .join(' ')
            .toLowerCase(),
        };
      }),
    [data]
  );

  const filtered = useMemo(
    () =>
      rows
        .filter((row) => {
          if (category !== 'all' && row.categoryTag !== category) return false;
          if (status !== 'all' && row.status !== status) return false;
          if (assignee !== 'all' && row.assignee !== assignee) return false;
          return !search || row.haystack.includes(search);
        })
        .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
    [rows, category, status, assignee, search]
  );

  const filteredTotal = filtered.reduce((sum, row) => sum + row.count, 0);
  const grandTotal = Number(data?.total || 0);
  const hasFilters = category !== 'all' || status !== 'all' || assignee !== 'all' || query !== '';
  const updatedAt = data?.updatedAt?.toDate ? data.updatedAt.toDate().toLocaleString() : null;

  const resetFilters = () => {
    setCategory('all');
    setStatus('all');
    setAssignee('all');
    setQuery('');
    setLimit(PAGE_SIZE);
  };

  const pickCategory = (tag) => {
    setCategory((current) => (current === tag ? 'all' : tag));
    setLimit(PAGE_SIZE);
  };

  if (loading || !isAdmin) return null;

  const cards = [
    { tag: UNCATEGORIZED_TAG, name: UNCATEGORIZED_LABEL, count: Number(byCategory[UNCATEGORIZED_TAG]?.count || 0) },
    ...categories.map(([tag, entry]) => ({ tag, name: entry?.name || tag, count: Number(entry?.count || 0) })),
  ];

  return (
    <section className="dashboard-panel" style={{ gridColumn: '1 / -1' }}>
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2 px-5 py-4 border-b border-slate-100">
        <div>
          <h2 className="text-sm font-bold text-slate-900">Categories</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Requests by category, status, and assignee. Requests with no category count as {UNCATEGORIZED_LABEL}.
          </p>
        </div>
        <p className="text-xs text-slate-400">{updatedAt ? `Updated ${updatedAt}` : 'Updated daily at 21:00'}</p>
      </div>

      {isLoading ? (
        <div className="p-5 grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-24 rounded-xl bg-slate-100 animate-pulse" />
          ))}
        </div>
      ) : !data ? (
        <p className="p-8 text-center text-sm text-slate-500">Counts appear after the first daily summary runs.</p>
      ) : (
        <div className="p-5 space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {cards.map((card) => {
              const active = category === card.tag;
              const share = grandTotal ? Math.round((card.count / grandTotal) * 100) : 0;
              const isOther = card.tag === UNCATEGORIZED_TAG;
              return (
                <button
                  key={card.tag}
                  type="button"
                  onClick={() => pickCategory(card.tag)}
                  aria-pressed={active}
                  className={`group rounded-xl border p-4 text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                    active
                      ? 'border-amber-400 bg-amber-50 shadow-sm'
                      : isOther
                        ? 'border-amber-200 bg-amber-50/50 hover:border-amber-300'
                        : 'border-slate-200 bg-white hover:border-slate-300 hover:shadow-sm'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-semibold text-slate-700 truncate">{card.name}</p>
                    <span className="text-[10px] font-semibold text-slate-400 tabular-nums">{share}%</span>
                  </div>
                  <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">{card.count}</p>
                  <div className="mt-2 h-1 rounded-full bg-slate-100 overflow-hidden">
                    <div className={`h-full rounded-full ${isOther ? 'bg-amber-400' : 'bg-slate-700'}`} style={{ width: `${share}%` }} />
                  </div>
                  <div className="mt-2"><TagChip tag={card.tag} /></div>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr),180px,180px,auto] gap-2">
            <div className="relative">
              <MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setLimit(PAGE_SIZE);
                }}
                placeholder="Search category, tag, status, or person"
                aria-label="Search categories"
                className="form-input !pl-10"
              />
            </div>
            <select className="form-input" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">
              <option value="all">All statuses</option>
              {statuses.map((key) => (
                <option key={key} value={key}>{STATUS_LABELS[key] || key}</option>
              ))}
            </select>
            <select className="form-input" value={assignee} onChange={(e) => setAssignee(e.target.value)} aria-label="Assignee">
              <option value="all">All assignees</option>
              {assignees.map((email) => (
                <option key={email} value={email}>{personLabel(email)}</option>
              ))}
            </select>
            <button
              type="button"
              onClick={resetFilters}
              disabled={!hasFilters}
              className="btn-secondary gap-1.5 disabled:opacity-40"
            >
              <XMarkIcon className="h-4 w-4" /> Clear
            </button>
          </div>

          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-sm text-slate-700">
              <span className="font-bold text-slate-900 tabular-nums">{filteredTotal}</span> of{' '}
              <span className="tabular-nums">{grandTotal}</span> request{grandTotal === 1 ? '' : 's'}
              {category !== 'all' && (
                <> in <span className="font-semibold">{cards.find((c) => c.tag === category)?.name || category}</span></>
              )}
            </p>
            <p className="text-xs text-slate-400">
              {filtered.length} group{filtered.length === 1 ? '' : 's'}
            </p>
          </div>

          {filtered.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center">
              <p className="text-sm font-medium text-slate-700">No requests match this view</p>
              <p className="text-xs text-slate-500 mt-1">Try a different search or clear the filters.</p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-2 text-left">Category</th>
                    <th className="px-4 py-2 text-left">Status</th>
                    <th className="px-4 py-2 text-left">Assignee</th>
                    <th className="px-4 py-2 text-right">Requests</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.slice(0, limit).map((row) => (
                    <tr key={`${row.categoryTag}|${row.status}|${row.assignee}`} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium text-slate-900">{row.name}</span>
                          <TagChip tag={row.categoryTag} />
                        </div>
                      </td>
                      <td className="px-4 py-2.5">
                        <span
                          className={`inline-flex rounded-md border px-2 py-0.5 text-xs font-semibold ${
                            STATUS_STYLES[row.status] || STATUS_STYLES.closed
                          }`}
                        >
                          {STATUS_LABELS[row.status] || row.status}
                        </span>
                      </td>
                      <td className={`px-4 py-2.5 ${row.assignee === 'unassigned' ? 'text-slate-400 italic' : 'text-slate-700'}`}>
                        {personLabel(row.assignee)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-slate-900">{row.count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {filtered.length > limit && (
                <button
                  type="button"
                  onClick={() => setLimit((n) => n + PAGE_SIZE * 2)}
                  className="w-full border-t border-slate-100 py-2.5 text-xs font-semibold text-amber-700 hover:bg-amber-50/50"
                >
                  Show more ({filtered.length - limit} remaining)
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
