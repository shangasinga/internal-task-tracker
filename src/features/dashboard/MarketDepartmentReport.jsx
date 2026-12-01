import { useDeferredValue, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { doc, getDoc } from 'firebase/firestore';
import { ArrowDownTrayIcon, MagnifyingGlassIcon } from '@heroicons/react/24/outline';
import { db } from '../../../firebaseConfig';
import { usePermissions } from '../../hooks/usePermissions';
import { useLocalPages } from '../../hooks/useLocalPages';
import SegmentedTabs from '../../components/shared/SegmentedTabs';
import TablePagination from '../../components/shared/TablePagination';

const VIEWS = [
  { id: 'markets', label: 'Markets', noun: 'market' },
  { id: 'departments', label: 'Departments', noun: 'department' },
];

const COLUMNS = [
  { key: 'scoping', label: 'Scoping' },
  { key: 'wip', label: 'WIP' },
  { key: 'on_hold', label: 'On hold' },
  { key: 'deferred', label: 'Deferred' },
  { key: 'solved', label: 'Solved' },
];

async function fetchReport(id) {
  const snap = await getDoc(doc(db, 'metrics', id));
  return snap.exists() ? snap.data() : null;
}

function solvedShare(row) {
  return row.total ? Math.round(((row.solved || 0) / row.total) * 100) : 0;
}

function downloadCsv(view, rows) {
  const header = [view.label.slice(0, -1), 'Total', ...COLUMNS.map((c) => c.label), 'Closed', 'Solved %'];
  const lines = rows.map((row) => [
    row.label,
    row.total,
    ...COLUMNS.map((c) => row[c.key] || 0),
    row.closed || 0,
    solvedShare(row),
  ]);
  const csv = [header, ...lines]
    .map((line) => line.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
    .join('\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = Object.assign(document.createElement('a'), {
    href: url,
    download: `requests-by-${view.id}-${new Date().toISOString().slice(0, 10)}.csv`,
  });
  link.click();
  URL.revokeObjectURL(url);
}

export default function MarketDepartmentReport() {
  const { canMutateRequests, loading } = usePermissions();
  const [viewId, setViewId] = useState('markets');
  const [query, setQuery] = useState('');
  const search = useDeferredValue(query.trim().toLowerCase());
  const view = VIEWS.find((v) => v.id === viewId);

  const { data, isLoading, error } = useQuery({
    queryKey: ['teamReport', viewId],
    queryFn: () => fetchReport(viewId),
    enabled: canMutateRequests,
    staleTime: 5 * 60 * 1000,
  });

  const rows = useMemo(() => {
    const all = Array.isArray(data?.rows) ? data.rows : [];
    return search ? all.filter((row) => String(row.label).toLowerCase().includes(search)) : all;
  }, [data, search]);
  const pager = useLocalPages(rows, `${viewId}|${search}`);

  if (loading || !canMutateRequests) return null;

  const updatedAt = data?.updatedAt?.toDate ? data.updatedAt.toDate().toLocaleString() : null;

  return (
    <section className="dashboard-panel" style={{ gridColumn: '1 / -1' }}>
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2 px-5 py-4 border-b border-slate-100">
        <div>
          <h2 className="text-sm font-bold text-slate-900">Markets &amp; departments</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Requests per {view.noun} by status. A request that lists several {view.noun}s counts once in each.
          </p>
        </div>
        <p className="text-xs text-slate-400">{updatedAt ? `Updated ${updatedAt}` : 'Updated daily at 21:00'}</p>
      </div>

      <div className="p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center gap-2">
          <SegmentedTabs tabs={VIEWS} active={viewId} onChange={(id) => { setViewId(id); setQuery(''); }} />
          <div className="relative flex-1">
            <MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Search ${view.noun}s`}
              aria-label={`Search ${view.noun}s`}
              className="form-input !pl-10"
            />
          </div>
          <button
            type="button"
            className="btn-secondary gap-1.5 disabled:opacity-40"
            onClick={() => downloadCsv(view, rows)}
            disabled={!rows.length}
          >
            <ArrowDownTrayIcon className="h-4 w-4" /> Export CSV
          </button>
        </div>

        {error ? (
          <p role="alert" className="alert-error">This report could not be loaded. Refresh to try again.</p>
        ) : isLoading ? (
          <div className="h-40 rounded-xl bg-slate-100 animate-pulse" />
        ) : !data ? (
          <p className="py-8 text-center text-sm text-slate-500">This report appears after the next daily recount.</p>
        ) : (
          <>
            <p className="text-sm text-slate-700">
              <span className="font-bold text-slate-900 tabular-nums">{data.total ?? 0}</span> requests in total
              {data.multiValue ? (
                <span className="text-slate-500">
                  {' '}· {data.multiValue} list more than one {view.noun}, so the rows add up to more
                </span>
              ) : null}
              {data.unspecified ? (
                <span className="text-slate-500"> · {data.unspecified} with no {view.noun} (Unspecified)</span>
              ) : null}
            </p>
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-2 text-left">{view.label.slice(0, -1)}</th>
                    <th className="px-4 py-2 text-right">Total</th>
                    {COLUMNS.map((c) => (
                      <th key={c.key} className="px-4 py-2 text-right">{c.label}</th>
                    ))}
                    <th className="px-4 py-2 text-right">Solved %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pager.rows.length === 0 ? (
                    <tr>
                      <td colSpan={COLUMNS.length + 3} className="px-4 py-8 text-center text-slate-500">
                        No {view.noun}s match this search.
                      </td>
                    </tr>
                  ) : (
                    pager.rows.map((row) => (
                      <tr key={row.label} className="hover:bg-slate-50/70">
                        <td className={`px-4 py-2.5 font-medium ${row.label === 'Unspecified' ? 'text-slate-400 italic' : 'text-slate-900'}`}>
                          {row.label}
                        </td>
                        <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-slate-900">{row.total}</td>
                        {COLUMNS.map((c) => (
                          <td key={c.key} className="px-4 py-2.5 text-right tabular-nums text-slate-700">{row[c.key] || 0}</td>
                        ))}
                        <td className="px-4 py-2.5 text-right tabular-nums text-slate-700">{solvedShare(row)}%</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
              <TablePagination pager={pager} noun={`${view.noun}s`} className="border-t border-slate-100" />
            </div>
          </>
        )}
      </div>
    </section>
  );
}
