import { doc } from 'firebase/firestore';
import { normalizeTaskStatus, statusToDisplay, statusToLegacy } from '../constants/taskConstants';
import { normalizeIntakeDoc } from '../lib/taskAdapter';
import { isOverdue } from './dateUtils';

/** Email stored as a string or as { userEmail } / { email }. */
export function assigneeEmail(value) {
  if (!value) return '';
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'object') {
    return String(value.userEmail || value.email || '').trim();
  }
  return String(value).trim();
}

export function assigneeLabel(value) {
  const email = assigneeEmail(value);
  if (!email) return 'Unassigned';
  const at = email.indexOf('@');
  return at > 0 ? email.slice(0, at) : email;
}

/** Requester as a readable name plus their email, e.g. "jane.doe@x.com" -> { name: 'Jane Doe', email }. */
export function requesterOf(row) {
  const raw = String(row?.requesterEmail || row?.requestor || row?.requestedBy || '').trim();
  if (!raw) return { name: '', email: '' };
  if (!raw.includes('@')) return { name: raw, email: '' };
  const name = raw
    .split('@')[0]
    .replace(/[._-]+/g, ' ')
    .replace(/\d+/g, '')
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());
  return { name: name || raw, email: raw.toLowerCase() };
}

/**
 * Firestore document ids are strings. A numeric `id` field on the document
 * must not replace the real id — doc() then throws "indexOf is not a function".
 */
export function requestDocumentId(row) {
  if (typeof row?.id === 'string' && row.id.trim()) return row.id.trim();
  const ticket = row?.ticketNumber || row?.row_id;
  if (typeof ticket === 'string' && ticket.trim()) return ticket.trim();
  if (row?.id != null && String(row.id).trim()) return String(row.id).trim();
  return '';
}

export function closureDaysValue(value) {
  const days = Number.parseInt(String(value ?? '').trim(), 10);
  if (!Number.isInteger(days) || days < 1 || days > 90) return null;
  return days;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * The intake form has no time-requirement question, so ingestion leaves slaDueAt
 * empty and flags the ticket. The SLA jobs only read slaDueAt, so it has to be set
 * when the team enters the days.
 */
export function slaFieldsFromDays(row, value, now = Date.now()) {
  const days = closureDaysValue(value);
  if (days == null) return {};
  const fields = {
    slaDueAt: new Date(now + days * DAY_MS),
    timeRequirementDays: days,
  };
  const reason = String(row?.needsReviewReason || row?.flagReason || '');
  if (/^Time requirement/i.test(reason)) {
    fields.needsReview = false;
    fields.needsReviewReason = null;
    if (!row?.needsRework) {
      fields.flags = { needsClarification: false, needsRework: false };
    }
  }
  return fields;
}

/**
 * REQ tickets always use `requests`, even if a list row was tagged `tasks`.
 * Legacy non-REQ rows stay on the collection they were loaded from.
 */
export function intakeCollectionName(row) {
  const id = requestDocumentId(row);
  if (id.startsWith('REQ-')) return 'requests';
  const tagged = String(row?._sourceCollection || 'requests');
  return tagged === 'tasks' ? 'tasks' : 'requests';
}

function rowMillis(row) {
  const stamp = row?.updatedAt || row?.updated_at || row?.createdAt;
  if (stamp?.toMillis) return stamp.toMillis();
  if (stamp instanceof Date) return stamp.getTime();
  const parsed = Date.parse(stamp || '');
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * When the same id exists in both collections, keep the requests document
 * as the one the panel reads and writes. If the tasks copy was edited later,
 * show those workflow fields until the next save writes them onto requests.
 */
export function preferCanonicalIntake(existing, incoming) {
  if (!existing) return incoming;
  if (!incoming) return existing;
  const canonical = existing._sourceCollection === 'requests' ? existing : incoming._sourceCollection === 'requests' ? incoming : existing;
  const other = canonical === existing ? incoming : existing;
  if (canonical._sourceCollection !== 'requests') return canonical;
  if (rowMillis(other) <= rowMillis(canonical)) {
    return { ...canonical, _sourceCollection: 'requests' };
  }
  return {
    ...canonical,
    _sourceCollection: 'requests',
    id: canonical.id,
    assigned_to: other.assigned_to || canonical.assigned_to,
    assignedTo: other.assignedTo || canonical.assignedTo,
    assigned_by: other.assigned_by || canonical.assigned_by,
    assignee_notes: other.assignee_notes || canonical.assignee_notes,
    status: other.status || canonical.status,
    request_status: other.request_status || canonical.request_status,
    priority: other.priority || canonical.priority,
    request_priority: other.request_priority || canonical.request_priority,
    estimated_closure_days: other.estimated_closure_days ?? canonical.estimated_closure_days,
    timeRequirementDays: other.timeRequirementDays ?? canonical.timeRequirementDays,
    observation: other.observation || canonical.observation,
    needsClarification: other.needsClarification ?? canonical.needsClarification,
    needsRework: other.needsRework ?? canonical.needsRework,
    flagReason: other.flagReason || canonical.flagReason,
  };
}

/** Firestore doc ref for intake rows. REQ tickets always use `requests`. */
export function getIntakeDocRef(db, row) {
  const id = requestDocumentId(row);
  if (!id) throw new Error('This request has no id, so it cannot be updated.');
  return doc(db, intakeCollectionName(row), id);
}

export function getRequestStatus(request) {
  return statusToDisplay(normalizeTaskStatus(request?.status || request?.request_status || request?.statusLabel));
}

/**
 * Overdue means the clock is running and the due day has passed: only Scoping
 * and WIP. Solved and Closed are finished; On Hold and Deferred are paused.
 */
export function isRequestOverdue(request, now = new Date()) {
  const status = normalizeTaskStatus(request?.status || request?.request_status || request?.statusLabel);
  if (status !== 'scoping' && status !== 'wip') return false;
  const due = getRequestDueDate(request);
  return Boolean(due) && isOverdue(due, now);
}

export function getRequestPriority(request) {
  const p = request?.priority || request?.request_priority || 'medium';
  const lower = String(p).toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

export function getRequestDueDate(request) {
  const asDay = (value) => {
    if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString().slice(0, 10);
    if (typeof value?.toDate === 'function') {
      try {
        const date = value.toDate();
        if (date instanceof Date && !Number.isNaN(date.getTime())) return date.toISOString().slice(0, 10);
      } catch {
        return null;
      }
    }
    if (typeof value === 'string' && value.trim()) return value.trim().slice(0, 10);
    return null;
  };
  // slaDueAt is the due date the backend uses for reminders and overdue
  // counts; the older date fields are fallbacks for requests without one.
  return (
    asDay(request?.slaDueAt) ||
    asDay(request?.dueDate) ||
    asDay(request?.estimated_closure_date) ||
    asDay(request?.estimatedClosureDate) ||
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

/** Assigned to a teammate other than `me`, in any status. */
export function isHandledByOthers(request, me) {
  const assigned = assigneeEmail(request?.assigned_to || request?.assignedTo || request?.assignment).toLowerCase();
  const self = String(me || '').trim().toLowerCase();
  return assigned !== '' && assigned !== 'unassigned' && assigned !== self;
}

export function statusMatchesFilter(request, filter) {
  if (!filter || filter === 'All') return true;
  const status = normalizeTaskStatus(request.status || request.request_status);
  const f = normalizeTaskStatus(filter);
  return status === f;
}
