import { assignIntakeTask, saveRequestCategory, updateIntakeTaskStatus } from './taskService';
import { assigneeEmail, getRequestPriority } from '../utils/requestUtils';
import { normalizeRequestStatus } from '../constants/taskConstants';

/** Statuses that can be set in bulk. Solved needs per-request documentation, so it stays in the side panel. */
export const BULK_STATUSES = [
  { value: 'scoping', label: 'Scoping' },
  { value: 'wip', label: 'WIP' },
  { value: 'on_hold', label: 'On Hold' },
  { value: 'deferred', label: 'Deferred' },
];

function ticketOf(row) {
  return row?.ticketNumber || row?.row_id || row?.id || 'request';
}

/** Applies `update` to each row in turn and reports what changed, what was skipped and what failed. */
export async function runBulk(rows, update) {
  const result = { updated: [], skipped: [], failed: [] };
  for (const row of rows) {
    try {
      const outcome = await update(row);
      (outcome === 'skipped' ? result.skipped : result.updated).push(ticketOf(row));
    } catch (err) {
      result.failed.push({ ticket: ticketOf(row), message: err?.message || 'Update failed' });
    }
  }
  return result;
}

export function bulkAssign(rows, { assignedTo, notes = '', actor }) {
  const next = String(assignedTo || '').trim().toLowerCase();
  return runBulk(rows, async (row) => {
    if (assigneeEmail(row.assigned_to || row.assignedTo || row.assignment).toLowerCase() === next) return 'skipped';
    await assignIntakeTask({
      row,
      assignedTo: next,
      assignedBy: actor,
      notes,
      currentUserEmail: actor,
      categoryTag: row.categoryTag || '',
      categoryName: row.categoryName || '',
    });
    return 'updated';
  });
}

/** True when a reason must be given: pausing, or reopening any solved request. */
export function bulkStatusNeedsReason(rows, status) {
  if (status === 'on_hold' || status === 'deferred') return true;
  return status === 'wip' && rows.some((row) => normalizeRequestStatus(row.status || row.request_status) === 'solved');
}

export function bulkStatus(rows, { status, days, reason = '', actor, now = new Date() }) {
  const closure = new Date(now);
  closure.setDate(closure.getDate() + Number(days));
  const estimatedClosureDate = closure.toISOString().slice(0, 10);
  return runBulk(rows, async (row) => {
    if (normalizeRequestStatus(row.status || row.request_status) === status) return 'skipped';
    await updateIntakeTaskStatus({
      row,
      status,
      priority: getRequestPriority(row).toLowerCase(),
      estimatedClosureDays: String(days),
      estimatedClosureDate,
      triageSize: row.triageSize || '',
      observation: reason.trim() || row.observation || '',
      currentUserEmail: actor,
    });
    return 'updated';
  });
}

export function bulkCategory(rows, { categoryTag, categoryName, actor }) {
  return runBulk(rows, async (row) => {
    if ((row.categoryTag || '') === (categoryTag || '')) return 'skipped';
    await saveRequestCategory({ row, categoryTag, categoryName, currentUserEmail: actor });
    return 'updated';
  });
}

/** One line for the user, e.g. "Updated 4 requests. 1 already matched. REQ-1 failed: …". */
export function bulkSummary({ updated, skipped, failed }) {
  const parts = [`Updated ${updated.length} request${updated.length === 1 ? '' : 's'}.`];
  if (skipped.length) parts.push(`${skipped.length} already matched.`);
  if (failed.length) {
    parts.push(`${failed.length} failed: ${failed.map((f) => `${f.ticket} (${f.message})`).join(', ')}.`);
  }
  return parts.join(' ');
}
