import { doc } from 'firebase/firestore';
import { normalizeTaskStatus, statusToDisplay, statusToLegacy } from '../constants/taskConstants';
import { normalizeIntakeDoc } from '../lib/taskAdapter';

/** Firestore doc ref for intake rows (tasks or legacy requests). */
export function getIntakeDocRef(db, row) {
  const collectionName = row?._sourceCollection || 'tasks';
  return doc(db, collectionName, row.id);
}

export function getRequestStatus(request) {
  return statusToDisplay(normalizeTaskStatus(request?.status || request?.request_status || request?.statusLabel));
}

export function getRequestPriority(request) {
  const p = request?.priority || request?.request_priority || 'medium';
  const lower = String(p).toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

export function getRequestDueDate(request) {
  if (request?.dueDate instanceof Date) return request.dueDate.toISOString().slice(0, 10);
  return (
    request?.estimated_closure_date ||
    request?.dueDate ||
    request?.estimatedClosureDate ||
    null
  );
}

export function normalizeRequest(doc) {
  if (doc?.title && doc?.status && doc?._sourceCollection) {
    return {
      ...doc,
      status: statusToDisplay(doc.status),
      request_status: statusToLegacy(doc.status),
      request_priority: getRequestPriority(doc),
      estimated_closure_date: getRequestDueDate(doc),
      implementationDocumentation: doc.implementationDocumentation || null,
    };
  }
  const normalized = normalizeIntakeDoc(doc.id, doc, doc._sourceCollection || 'requests');
  return {
    ...normalized,
    status: statusToDisplay(normalized.status),
    request_status: statusToLegacy(normalized.status),
    request_priority: getRequestPriority(normalized),
    estimated_closure_date: getRequestDueDate(normalized),
  };
}

export function canonicalRequestFields({ status, priority, ...rest } = {}) {
  const payload = { ...rest };
  if (status !== undefined) {
    const snake = normalizeTaskStatus(status);
    payload.status = snake;
    payload.request_status = statusToLegacy(snake);
  }
  if (priority !== undefined) {
    const p = String(priority).toLowerCase();
    payload.priority = p;
    payload.request_priority = p.charAt(0).toUpperCase() + p.slice(1);
  }
  return payload;
}

export function statusMatchesFilter(request, filter) {
  if (!filter || filter === 'All') return true;
  const status = normalizeTaskStatus(request.status || request.request_status);
  const f = normalizeTaskStatus(filter);
  return status === f;
}
