import { getRequestDueDate } from '../../utils/requestUtils';
import { normalizeRequestStatus } from '../../constants/taskConstants';

export const URGENCY_GROUPS = [
  { id: 'overdue', label: 'Overdue', tone: 'text-red-700' },
  { id: 'week', label: 'Due in the next 7 days', tone: 'text-amber-700' },
  { id: 'later', label: 'Due later', tone: 'text-slate-700' },
  { id: 'none', label: 'No due date', tone: 'text-slate-500' },
  { id: 'paused', label: 'On hold or deferred', tone: 'text-slate-500' },
  { id: 'done', label: 'Solved', tone: 'text-emerald-700' },
];

function localDay(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/** Which urgency group a request falls in, judged by its status and due day. */
export function urgencyOf(row, now = new Date()) {
  const status = normalizeRequestStatus(row?.status || row?.request_status);
  if (status === 'solved' || status === 'closed') return 'done';
  if (status === 'on_hold' || status === 'deferred') return 'paused';
  const due = getRequestDueDate(row);
  if (!due) return 'none';
  const today = localDay(now);
  const weekEnd = new Date(now);
  weekEnd.setDate(weekEnd.getDate() + 6);
  if (due < today) return 'overdue';
  if (due <= localDay(weekEnd)) return 'week';
  return 'later';
}

/**
 * Rows split into urgency groups, in the order above, skipping empty groups.
 * Within a group the soonest due date comes first; rows without one keep their order.
 */
export function groupByUrgency(rows, now = new Date()) {
  const buckets = new Map(URGENCY_GROUPS.map((group) => [group.id, []]));
  const byDue = [...rows].sort((a, b) => {
    const left = getRequestDueDate(a) || '9999';
    const right = getRequestDueDate(b) || '9999';
    return left < right ? -1 : left > right ? 1 : 0;
  });
  for (const row of byDue) buckets.get(urgencyOf(row, now)).push(row);
  return URGENCY_GROUPS.map((group) => ({ ...group, rows: buckets.get(group.id) })).filter((group) => group.rows.length);
}
