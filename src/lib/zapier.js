import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../../firebaseConfig';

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

const ZAPIER_WEBHOOK_URL = cleanEnvUrl(import.meta.env.VITE_ZAPIER_WEBHOOK_URL);
const ASSIGNMENT_HOOK = cleanEnvUrl(import.meta.env.VITE_SELF_ASSIGNMENT_HOOKS);
const STATUS_HOOK = cleanEnvUrl(import.meta.env.VITE_SELF_CLOSUREDATE_HOOKS);
const INQUIRY_HOOK = cleanEnvUrl(import.meta.env.VITE_SELF_INQUIRES_HOOKS);

function resolveWebhookUrl(eventType) {
  if (ZAPIER_WEBHOOK_URL) return ZAPIER_WEBHOOK_URL;
  if (eventType === 'task_assigned') return ASSIGNMENT_HOOK || '';
  if (eventType === 'task_status_changed') return STATUS_HOOK || '';
  if (eventType === 'task_converted') return ASSIGNMENT_HOOK || STATUS_HOOK || '';
  return '';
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
export function buildAssignmentZapierPayload({ row = {}, assignedTo, assignedBy, notes = '', supportedBy = '' }) {
  const description =
    row.improvement_description || row.description || row.title || '';
  const systems =
    row.systems_involved ||
    (Array.isArray(row.systemsInvolved) ? row.systemsInvolved.join(', ') : '') ||
    '';
  return flattenZapierPayload({
    assigned_to: assignedTo,
    assigned_by: assignedBy,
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
  const description =
    row.improvement_description || row.description || row.title || '';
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
    event: 'task_status_changed',
  });
}

/**
 * POST to a Zapier Catch Hook.
 * Sends application/x-www-form-urlencoded (most reliable field mapping for Email Zaps)
 * and includes payload_json for consumers that prefer a single JSON blob.
 */
export async function postZapierHook(url, payload) {
  const target = cleanEnvUrl(url);
  if (!target) {
    console.warn('[Zapier] Missing webhook URL — payload not sent', payload);
    return { sent: false, skipped: true };
  }

  const flat = flattenZapierPayload(payload);
  if (!Object.keys(flat).length) {
    console.warn('[Zapier] Refusing to POST empty payload to', target);
    return { sent: false, error: 'empty_payload' };
  }

  const form = new URLSearchParams();
  for (const [key, value] of Object.entries(flat)) {
    form.append(key, value);
  }
  // Full JSON copy for HTML-heavy fields / debugging in Zapier
  form.append('payload_json', JSON.stringify(flat));

  try {
    const response = await fetch(target, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
      body: form.toString(),
    });

    if (!response.ok) {
      console.warn('[Zapier] Hook returned', response.status, target);
      return { sent: false, status: response.status, error: `HTTP ${response.status}`, payload: flat };
    }

    if (import.meta.env.DEV) {
      console.info('[Zapier] Sent', Object.keys(flat).length, 'fields →', target.slice(0, 48) + '…');
    }
    return { sent: true, status: response.status, payload: flat };
  } catch (err) {
    console.warn('[Zapier] POST failed:', err.message);
    return { sent: false, error: err.message, payload: flat };
  }
}

/**
 * Queue outbound Zapier events (README §8).
 * Writes to `webhooks` for audit and POSTs when a URL is available.
 */
export async function queueZapierEvent(eventType, data = {}) {
  const targetUrl = resolveWebhookUrl(eventType);
  const flatData = flattenZapierPayload({ event: eventType, ...data });
  const payload = {
    event: eventType,
    timestamp: new Date().toISOString(),
    ...flatData,
  };

  try {
    await addDoc(collection(db, 'webhooks'), {
      eventType,
      payload,
      targetUrl: targetUrl || '',
      status: targetUrl ? 'pending' : 'skipped',
      retryCount: 0,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('webhook queue write failed:', err.message);
  }

  if (!targetUrl) return { queued: true, sent: false };

  const result = await postZapierHook(targetUrl, payload);
  return { queued: true, ...result };
}

async function auditWebhook(eventType, targetUrl, result, payload) {
  try {
    await addDoc(collection(db, 'webhooks'), {
      eventType,
      payload,
      targetUrl: targetUrl || '',
      status: result.sent ? 'sent' : targetUrl ? 'failed' : 'skipped',
      retryCount: 0,
      createdAt: serverTimestamp(),
      error: result.error || null,
    });
  } catch (err) {
    console.warn('webhook audit write failed:', err.message);
  }
}

export async function notifyAssignmentZapier(input) {
  const payload =
    input && typeof input === 'object' && 'row' in input
      ? buildAssignmentZapierPayload(input)
      : flattenZapierPayload(input);

  const legacy = await postZapierHook(ASSIGNMENT_HOOK, payload);
  await auditWebhook('task_assigned', ASSIGNMENT_HOOK, legacy, payload);
  return legacy;
}

export async function notifyStatusZapier(input) {
  const payload =
    input && typeof input === 'object' && ('row' in input || 'estimatedClosureDays' in input)
      ? buildStatusZapierPayload(input)
      : flattenZapierPayload(input);

  const legacy = await postZapierHook(STATUS_HOOK, payload);
  await auditWebhook('task_status_changed', STATUS_HOOK, legacy, payload);
  return legacy;
}

export async function notifyInquiryZapier(payload) {
  const flat = flattenZapierPayload(payload);
  const legacy = await postZapierHook(INQUIRY_HOOK, flat);
  await auditWebhook('inquiry_sent', INQUIRY_HOOK, legacy, flat);
  return legacy;
}

export function getZapierHookStatus() {
  return {
    unified: Boolean(ZAPIER_WEBHOOK_URL),
    assignment: Boolean(ASSIGNMENT_HOOK),
    status: Boolean(STATUS_HOOK),
    inquiry: Boolean(INQUIRY_HOOK),
  };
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
