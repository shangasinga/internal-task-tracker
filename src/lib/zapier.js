import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../../firebaseConfig';
import { statusLinkFor } from './statusLink';

export const ZAPIER_EVENT_TYPES = [
  'task_created',
  'task_assigned',
  'task_status_changed',
  'task_converted',
  'task_overdue',
  'comment_added',
  'project_phase_changed',
];

/** Strip accidental quotes/whitespace from Vite env webhook URLs. */
export function cleanEnvUrl(value) {
  if (value == null) return '';
  let v = String(value).trim();
  if (
    (v.startsWith("'") && v.endsWith("'")) ||
    (v.startsWith('"') && v.endsWith('"'))
  ) {
    v = v.slice(1, -1).trim();
  }
  return v;
}

function isFirestoreSentinel(value) {
  return Boolean(
    value &&
      typeof value === 'object' &&
      (value._methodName || value.isEqual || value.constructor?.name === 'FieldValue')
  );
}

/** Coerce any value into a Zapier-safe string (never undefined). */
export function serializeZapierValue(value) {
  if (value == null) return '';
  if (isFirestoreSentinel(value)) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (typeof value?.toDate === 'function') {
    try {
      return value.toDate().toISOString();
    } catch {
      return '';
    }
  }
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? '' : value.toISOString();
  }
  if (Array.isArray(value)) {
    return value
      .map((item) => serializeZapierValue(item))
      .filter(Boolean)
      .join(', ');
  }
  if (typeof value === 'object') {
    // Plain { seconds, nanoseconds } Timestamp-like
    if (typeof value.seconds === 'number') {
      return new Date(value.seconds * 1000).toISOString();
    }
    try {
      return JSON.stringify(value);
    } catch {
      return '';
    }
  }
  return String(value);
}

/**
 * Flatten payload to a plain string map.
 * Zapier Catch Hooks map these as top-level fields for Email by Zapier.
 */
export function flattenZapierPayload(payload = {}) {
  const out = {};
  for (const [key, value] of Object.entries(payload || {})) {
    if (isFirestoreSentinel(value)) continue;
    // Keep nested plain objects only if they are email HTML blobs already stringified
    if (
      value &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      typeof value.toDate !== 'function' &&
      !(value instanceof Date) &&
      typeof value.seconds !== 'number'
    ) {
      // Flatten one level: inquiries: { subject } → skip; prefer pre-flattened keys
      continue;
    }
    out[key] = serializeZapierValue(value);
  }
  return out;
}

/**
 * Build the assignment payload Zapier email Zaps historically expect.
 */
export function buildAssignmentZapierPayload({
  row = {},
  assignedTo,
  assignedBy,
  notes = '',
  supportedBy = '',
  previousAssignee = '',
}) {
  const description = String(
    row.improvement_description || row.description || row.title || ''
  );
  const systems =
    row.systems_involved ||
    (Array.isArray(row.systemsInvolved) ? row.systemsInvolved.join(', ') : '') ||
    '';
  return flattenZapierPayload({
    assigned_to: assignedTo,
    assigned_by: assignedBy,
    previous_assignee: previousAssignee || '',
    reassigned: previousAssignee ? 'yes' : 'no',
    assignee_notes: notes,
    supported_by: supportedBy,
    assigned_date: new Date().toISOString(),
    row_id: row.row_id || row.id || '',
    task_id: row.id || '',
    title: row.title || description.slice(0, 80),
    departments: row.departments || row.department || '',
    department: row.departments || row.department || '',
    improvement_description: description,
    description,
    systems_involved: systems,
    systemsInvolved: systems,
    requestor: row.requestor || row.requestedBy || '',
    requestedBy: row.requestor || row.requestedBy || '',
    timestamp: row.timestamp || row.createdAt || row.created_at || new Date().toISOString(),
    request_status: row.request_status || row.status || '',
    request_priority: row.request_priority || row.priority || '',
    event: 'task_assigned',
  });
}

/**
 * Build status / closure payload for legacy Catch Hooks.
 */
export function buildStatusZapierPayload({
  row = {},
  status,
  priority,
  estimatedClosureDays,
  estimatedClosureDate,
  triageSize = '',
  observation = '',
  fromStatus = '',
  currentUserEmail = '',
}) {
  const description = String(
    row.improvement_description || row.description || row.title || ''
  );
  const systems =
    row.systems_involved ||
    (Array.isArray(row.systemsInvolved) ? row.systemsInvolved.join(', ') : '') ||
    '';
  return flattenZapierPayload({
    estimated_closure_days: estimatedClosureDays,
    estimated_closure_date: estimatedClosureDate,
    request_status: status,
    request_priority: priority,
    status,
    priority,
    triageSize,
    observation,
    submission_date: new Date().toISOString(),
    completion_schedule_set_by: currentUserEmail,
    updated_by: currentUserEmail,
    row_id: row.row_id || row.id || '',
    task_id: row.id || '',
    title: row.title || description.slice(0, 80),
    departments: row.departments || row.department || '',
    improvement_description: description,
    description,
    systems_involved: systems,
    requestor: row.requestor || row.requestedBy || '',
    timestamp: row.timestamp || row.createdAt || '',
    from_status: fromStatus,
    to_status: status,
    assigned_to: row.assigned_to || row.assignedTo || '',
    participants: (Array.isArray(row.participants) ? row.participants : []).join(', '),
    status_link: statusLinkFor(row),
    event: 'task_status_changed',
  });
}

function mapEventToOutboxKind(eventType) {
  if (eventType === 'task_assigned') return 'assignment';
  if (eventType === 'task_status_changed') return 'requester_status';
  if (eventType === 'task_created') return 'confirmation';
  if (eventType === 'task_overdue') return 'sla';
  if (eventType === 'inquiry_sent' || eventType === 'follow_up') return 'follow_up';
  return 'follow_up';
}

/**
 * Queue outbound Zapier events via Firestore outbox (README §11.4).
 * Catch-hook URLs stay in Cloud Functions. The browser only writes `pending` events.
 */
export async function queueZapierEvent(eventType, data = {}) {
  const flatData = flattenZapierPayload({ event: eventType, ...data });
  const payload = {
    event: eventType,
    timestamp: new Date().toISOString(),
    ...flatData,
  };
  // Every queued event names its request: the rules reject events that do not.
  const requestId = data.taskId || data.requestId || data.task_id || null;
  const eventId = `${eventType}:${requestId || data.row_id || 'x'}:${Date.now()}`;
  const destination = mapEventToOutboxKind(eventType);

  await addDoc(collection(db, 'webhookOutbox'), {
    schemaVersion: 1,
    eventType,
    destination,
    kind: destination,
    status: 'pending',
    attempts: 0,
    maxAttempts: 5,
    eventId,
    requestId,
    ticketNumber: data.ticketNumber || data.row_id || null,
    payload,
    createdAt: serverTimestamp(),
    nextRetryAt: serverTimestamp(),
    leaseOwner: null,
    leaseExpiresAt: null,
    lastError: null,
  });
  return { queued: true, sent: false, success: true, via: 'webhookOutbox' };
}

export async function notifyAssignmentZapier(input) {
  const payload =
    input && typeof input === 'object' && 'row' in input
      ? buildAssignmentZapierPayload(input)
      : flattenZapierPayload(input);
  return queueZapierEvent('task_assigned', payload);
}

export async function notifyStatusZapier(input) {
  const payload =
    input && typeof input === 'object' && ('row' in input || 'estimatedClosureDays' in input)
      ? buildStatusZapierPayload(input)
      : flattenZapierPayload(input);
  return queueZapierEvent('task_status_changed', payload);
}

export async function notifyInquiryZapier(payload) {
  return queueZapierEvent('inquiry_sent', flattenZapierPayload(payload));
}

export const zapier = {
  taskCreated: (taskId, title, type) =>
    queueZapierEvent('task_created', { taskId, title, type }),
  taskAssigned: (taskId, assignedTo, assignedBy) =>
    queueZapierEvent('task_assigned', { taskId, assignedTo, assignedBy }),
  taskStatusChanged: (taskId, title, from, to, changedBy) =>
    queueZapierEvent('task_status_changed', { taskId, title, from, to, changedBy }),
  taskConverted: (taskId, projectId, projectName) =>
    queueZapierEvent('task_converted', { taskId, projectId, projectName }),
  taskOverdue: (taskId, title, dueDate) =>
    queueZapierEvent('task_overdue', { taskId, title, dueDate }),
  commentAdded: (payload) => queueZapierEvent('comment_added', payload),
  projectPhaseChanged: (projectId, from, to) =>
    queueZapierEvent('project_phase_changed', { projectId, from, to }),
};
