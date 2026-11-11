export function statusClass(raw) {
  const s = String(raw || '').toLowerCase().replace(/_/g, ' ').trim();
  // v2 Solved (+ legacy done)
  if (['solved', 'done', 'completed', 'complete'].includes(s)) {
    return 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200/80';
  }
  // v2 WIP
  if (['wip', 'in progress', 'in-progress', 'work in progress'].includes(s)) {
    return 'bg-sky-50 text-sky-800 ring-1 ring-sky-200/80';
  }
  // v2 Scoping
  if (['scoping', 'in review', 'in-review', 'new', 'open', 'approved'].includes(s)) {
    return 'bg-amber-50 text-amber-900 ring-1 ring-amber-200/80';
  }
  // v2 On Hold / Deferred
  if (['on hold', 'on-hold', 'deferred', 'cancelled', 'canceled'].includes(s)) {
    return 'bg-slate-100 text-slate-600 ring-1 ring-slate-200';
  }
  if (s === 'overdue') return 'bg-red-50 text-red-800 ring-1 ring-red-200/80';
  if (s === 'due soon' || s === 'due_soon') return 'bg-orange-50 text-orange-800 ring-1 ring-orange-200/80';
  if (s === 'paused') return 'bg-slate-100 text-slate-600 ring-1 ring-slate-200';
  if (s === 'high') return 'bg-orange-50 text-orange-800 ring-1 ring-orange-200/80';
  if (s === 'medium') return 'bg-slate-50 text-slate-700 ring-1 ring-slate-200';
  if (s === 'low') return 'bg-white text-slate-500 ring-1 ring-slate-200';
  return 'bg-slate-50 text-slate-700 ring-1 ring-slate-200';
}

export function formatTimestamp(timestamp) {
  if (!timestamp) return '';
  try {
    if (typeof timestamp?.toDate === 'function') {
      const date = timestamp.toDate();
      return date instanceof Date && !Number.isNaN(date.getTime()) ? date.toLocaleString() : '';
    }
    if (timestamp instanceof Date) {
      return Number.isNaN(timestamp.getTime()) ? '' : timestamp.toLocaleString();
    }
    if (typeof timestamp === 'string' || typeof timestamp === 'number') {
      const date = new Date(timestamp);
      return Number.isNaN(date.getTime()) ? String(timestamp) : date.toLocaleString();
    }
  } catch {
    return '';
  }
  return '';
}

export function formatArrayData(data) {
  if (!data) return '';
  if (Array.isArray(data)) return data.map((item) => (item == null ? '' : String(item))).filter(Boolean).join(', ');
  return typeof data === 'string' ? data : String(data);
}
