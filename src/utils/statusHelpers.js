export function statusClass(raw) {
  const s = String(raw || '').toLowerCase().replace(/_/g, ' ');
  if (['done', 'completed', 'complete'].includes(s)) return 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200/80';
  if (['in progress', 'in-progress', 'wip', 'work in progress'].includes(s)) return 'bg-sky-50 text-sky-800 ring-1 ring-sky-200/80';
  if (['in review', 'in-review', 'scoping'].includes(s)) return 'bg-violet-50 text-violet-800 ring-1 ring-violet-200/80';
  if (['approved', 'testing'].includes(s)) return 'bg-indigo-50 text-indigo-800 ring-1 ring-indigo-200/60';
  if (['new', 'open'].includes(s)) return 'bg-amber-50 text-amber-900 ring-1 ring-amber-200/80';
  if (['cancelled', 'canceled', 'deferred', 'on-hold', 'on hold'].includes(s)) return 'bg-slate-100 text-slate-600 ring-1 ring-slate-200';
  if (s === 'archived') return 'bg-slate-200 text-slate-600 ring-1 ring-slate-300/60';
  if (s === 'active') return 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200/80';
  if (s === 'inactive' || s === 'pending') return 'bg-amber-50 text-amber-800 ring-1 ring-amber-200/60';
  if (s === 'critical') return 'bg-red-50 text-red-800 ring-1 ring-red-200/80';
  if (s === 'high') return 'bg-orange-50 text-orange-800 ring-1 ring-orange-200/80';
  if (s === 'medium') return 'bg-slate-50 text-slate-700 ring-1 ring-slate-200';
  if (s === 'low') return 'bg-white text-slate-500 ring-1 ring-slate-200';
  return 'bg-slate-50 text-slate-700 ring-1 ring-slate-200';
}

export function formatTimestamp(timestamp) {
  if (!timestamp) return 'N/A';
  if (timestamp.toDate) return timestamp.toDate().toLocaleString();
  if (typeof timestamp === 'string') {
    const d = new Date(timestamp);
    return isNaN(d.getTime()) ? timestamp : d.toLocaleString();
  }
  return String(timestamp);
}

export function formatArrayData(data) {
  if (!data) return 'N/A';
  return Array.isArray(data) ? data.join(', ') : data;
}
