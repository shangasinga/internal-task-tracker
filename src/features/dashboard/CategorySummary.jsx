import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { doc, getDoc } from 'firebase/firestore';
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

async function fetchCategorySummary() {
  const snap = await getDoc(doc(db, 'metrics', 'categories'));
  return snap.exists() ? snap.data() : null;
}

function personLabel(email) {
  if (!email || email === 'unassigned') return 'Unassigned';
  return email.split('@')[0];
}

export default function CategorySummary() {
  const { isAdmin, loading } = usePermissions();
  const [category, setCategory] = useState('all');
  const [status, setStatus] = useState('all');
  const [assignee, setAssignee] = useState('all');
  const { data, isLoading } = useQuery({
    queryKey: ['categorySummary'],
    queryFn: fetchCategorySummary,
    enabled: isAdmin,
    staleTime: 60 * 1000,
  });

  const rows = Array.isArray(data?.rows) ? data.rows : [];
  const byCategory = data?.byCategory || {};
  const categories = Object.entries(byCategory).sort(([a], [b]) => {
    if (a === UNCATEGORIZED_TAG) return -1;
    if (b === UNCATEGORIZED_TAG) return 1;
    return String(byCategory[a]?.name || a).localeCompare(String(byCategory[b]?.name || b));
  });
  const statuses = Object.keys(data?.byStatus || {});
  const assignees = Object.keys(data?.byAssignee || {});

  const filtered = useMemo(
    () =>
      rows.filter((row) => {
        if (category !== 'all' && row.categoryTag !== category) return false;
        if (status !== 'all' && row.status !== status) return false;
        if (assignee !== 'all' && row.assignee !== assignee) return false;
        return true;
      }),
    [rows, category, status, assignee]
  );
  const filteredTotal = filtered.reduce((sum, row) => sum + Number(row.count || 0), 0);
  const otherCount = Number(byCategory[UNCATEGORIZED_TAG]?.count || 0);

  if (loading || !isAdmin) return null;

  return (
    <section className="dashboard-panel" style={{ gridColumn: '1 / -1' }}>
      <div className="px-5 py-4 border-b border-slate-100">
        <h2 className="text-sm font-bold text-slate-900">Categories</h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Daily totals by category, status, and assignee. Requests with no category are labelled {UNCATEGORIZED_LABEL}.
        </p>
      </div>
      <div className="p-5 space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-amber-800">{UNCATEGORIZED_LABEL}</p>
            <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
              {isLoading || !data ? '—' : otherCount}
            </p>
            <p className="text-xs text-amber-800/80 mt-0.5">No category yet</p>
          </div>
          {categories
            .filter(([tag]) => tag !== UNCATEGORIZED_TAG)
            .map(([tag, entry]) => (
              <div key={tag} className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400 truncate">{entry.name || tag}</p>
                <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">{entry.count}</p>
                <p className="text-xs text-slate-500 mt-0.5">{tag}</p>
              </div>
            ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <select className="form-input" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="all">All categories</option>
            <option value={UNCATEGORIZED_TAG}>{UNCATEGORIZED_LABEL}</option>
            {categories
              .filter(([tag]) => tag !== UNCATEGORIZED_TAG)
              .map(([tag, entry]) => (
                <option key={tag} value={tag}>{entry.name || tag}</option>
              ))}
          </select>
          <select className="form-input" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="all">All statuses</option>
            {statuses.map((key) => (
              <option key={key} value={key}>{STATUS_LABELS[key] || key}</option>
            ))}
          </select>
          <select className="form-input" value={assignee} onChange={(e) => setAssignee(e.target.value)}>
            <option value="all">All assignees</option>
            {assignees.map((email) => (
              <option key={email} value={email}>{personLabel(email)}</option>
            ))}
          </select>
        </div>

        <p className="text-sm text-slate-600">
          {data
            ? `${filteredTotal} request${filteredTotal === 1 ? '' : 's'} in this view. Updated ${
                data.updatedAt?.toDate ? data.updatedAt.toDate().toLocaleString() : 'on the daily run'
              }.`
            : 'Counts appear after the daily summary runs.'}
        </p>
      </div>
    </section>
  );
}
