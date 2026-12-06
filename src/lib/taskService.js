import {
  collection,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  where,
  orderBy,
  limit,
  serverTimestamp,
  writeBatch,
  increment,
  deleteField,
} from 'firebase/firestore';
import { db } from '../../firebaseConfig';
import {
  DEFAULT_CONVERSION_CRITERIA,
  PRIMARY_INTAKE_COLLECTION,
  INTAKE_COLLECTIONS,
} from '../constants/catalog';
import { normalizeIntakeDoc, checkConversionCriteria } from './taskAdapter';
import { queueZapierEvent, notifyAssignmentZapier, notifyStatusZapier } from './zapier';
import { getIntakeDocRef, canonicalRequestFields, getRequestStatus, getRequestPriority, preferCanonicalIntake, intakeCollectionName, slaFieldsFromDays } from '../utils/requestUtils';
import { bumpUserMetrics } from './firestore/metrics';
import { normalizeImplementationDocumentation } from '../constants/implementationDocs';
import {
  validateImplementationDocumentation,
  firstImplementationDocError,
} from '../utils/implementationDocsValidation';
import { notifyRecipient } from './requestCollaboration';
import { assertValidParticipants } from './requestParticipants';
import { normalizeTaskStatus } from '../constants/taskConstants';

export { checkConversionCriteria };

const TASKS_COL = PRIMARY_INTAKE_COLLECTION;
const PROJECTS_COL = 'projects';
const PROJECT_TASKS_COL = 'projectTasks';
const COMMENTS_COL = 'comments';
const TIME_LOGS_COL = 'timeLogs';
const ACTIVITY_LOGS_COL = 'activityLogs';
const SETTINGS_COL = 'settings';

function generateTitle(description) {
  const clean = String(description || '').replace(/\s+/g, ' ').trim();
  return clean.length > 80 ? `${clean.slice(0, 80)}…` : clean || 'Untitled task';
}

async function logActivity(entityType, entityId, action, performedBy, details = {}) {
  try {
    await addDoc(collection(db, ACTIVITY_LOGS_COL), {
      entityType,
      entityId,
      action,
      performedBy,
      details,
      timestamp: serverTimestamp(),
    });
  } catch (err) {
    console.warn('activityLogs write skipped:', err.message);
  }
}

export async function getAppSettings() {
  const snap = await getDoc(doc(db, SETTINGS_COL, 'app'));
  if (snap.exists()) return snap.data();
  // Fallback to org/settings used by current app
  const org = await getDoc(doc(db, 'org', 'settings'));
  if (org.exists()) {
    const data = org.data();
    return {
      conversionCriteria: {
        ...DEFAULT_CONVERSION_CRITERIA,
        ...(data.conversionCriteria || {}),
      },
      ...data,
    };
  }
  return { conversionCriteria: DEFAULT_CONVERSION_CRITERIA };
}

/** Load `requests` first, then legacy `tasks`. The same id stays on `requests`. */
export async function fetchIntakeTasks(max = 500) {
  const byId = new Map();

  for (const colName of INTAKE_COLLECTIONS) {
    try {
      const q = query(collection(db, colName), limit(max));
      const snap = await getDocs(q);
      snap.docs.forEach((d) => {
        const row = normalizeIntakeDoc(d.id, d.data(), colName);
        byId.set(row.id, preferCanonicalIntake(byId.get(row.id), row));
      });
    } catch (err) {
      console.warn(`Could not read ${colName}:`, err.message);
    }
  }

  return [...byId.values()].sort((a, b) => {
    const ta = a.createdAt?.getTime?.() || 0;
    const tb = b.createdAt?.getTime?.() || 0;
    return tb - ta;
  });
}

export async function createTask(taskData) {
  const title = generateTitle(taskData.description || taskData.title);
  const { suggest, criteriaMet } = checkConversionCriteria(taskData);
  const docRef = await addDoc(collection(db, TASKS_COL), {
    ...taskData,
    title,
    suggestConversion: suggest,
    conversionCriteriaMet: criteriaMet,
    actualHours: 0,
    isOverdue: false,
    isProject: false,
    status: taskData.status || 'new',
    priority: taskData.priority || 'medium',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  await logActivity('task', docRef.id, 'created', taskData.requestedBy, { title, type: taskData.type });
  await queueZapierEvent('task_created', { taskId: docRef.id, title, type: taskData.type });
  return docRef.id;
}

export async function updateTaskStatus(taskId, newStatus, userId, sourceCollection = TASKS_COL) {
  const taskRef = doc(db, sourceCollection, taskId);
  const taskSnap = await getDoc(taskRef);
  if (!taskSnap.exists()) throw new Error('Task not found');
  const oldStatus = taskSnap.data().status || taskSnap.data().request_status;
  const updates = {
    status: newStatus,
    request_status: newStatus,
    updatedAt: serverTimestamp(),
  };
  if (newStatus === 'in_progress') updates.startedAt = serverTimestamp();
  if (newStatus === 'done') updates.completedAt = serverTimestamp();
  await updateDoc(taskRef, updates);
  await logActivity('task', taskId, 'status_changed', userId, { from: oldStatus, to: newStatus });
  await queueZapierEvent('task_status_changed', {
    taskId,
    from: oldStatus,
    to: newStatus,
    changedBy: userId,
  });
}

export async function assignTask(taskId, assignedTo, assignedBy, sourceCollection = TASKS_COL) {
  await updateDoc(doc(db, sourceCollection, taskId), {
    assignedTo,
    assigned_to: assignedTo,
    updatedAt: serverTimestamp(),
  });
  await logActivity('task', taskId, 'assigned', assignedBy, { assignedTo });
  await queueZapierEvent('task_assigned', { taskId, assignedTo, assignedBy });
}

export async function deleteTask(taskId, userId, sourceCollection = TASKS_COL) {
  await deleteDoc(doc(db, sourceCollection, taskId));
  await logActivity('task', taskId, 'deleted', userId, {});
}

/**
 * Discarded in Build Pack v2 — “Project” is a derived classification only.
 * Callers should not invoke this; kept to avoid broken imports during migration.
 */
export async function convertToProject() {
  throw new Error(
    'Convert-to-project is removed. Use classification=project (30–90 day time requirement).'
  );
}

export async function addComment(comment) {
  await addDoc(collection(db, COMMENTS_COL), {
    ...comment,
    createdAt: serverTimestamp(),
  });
  await logActivity('task', comment.taskId || comment.projectId || '', 'commented', comment.author, {
    authorName: comment.authorName,
  });
  await queueZapierEvent('comment_added', {
    taskId: comment.taskId,
    projectId: comment.projectId,
    author: comment.authorName,
  });
}

export async function addTimeLog(log) {
  await addDoc(collection(db, TIME_LOGS_COL), {
    ...log,
    loggedAt: serverTimestamp(),
  });
  if (log.taskId) {
    const col = log.sourceCollection || TASKS_COL;
    await updateDoc(doc(db, col, log.taskId), {
      actualHours: increment(log.hours),
      updatedAt: serverTimestamp(),
    });
  }
  if (log.projectTaskId) {
    await updateDoc(doc(db, PROJECT_TASKS_COL, log.projectTaskId), {
      actualHours: increment(log.hours),
      updatedAt: serverTimestamp(),
    });
  }
  await logActivity('task', log.taskId || log.projectTaskId || '', 'time_logged', log.userId, {
    hours: log.hours,
    description: log.description,
  });
}

export async function getComments(entityId, entityType = 'task') {
  const field = entityType === 'task' ? 'taskId' : 'projectId';
  const q = query(collection(db, COMMENTS_COL), where(field, '==', entityId), orderBy('createdAt', 'desc'));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

function activityTime(item) {
  const stamp = item?.timestamp || item?.createdAt;
  if (typeof stamp?.toMillis === 'function') {
    try {
      return stamp.toMillis();
    } catch {
      return 0;
    }
  }
  if (stamp instanceof Date) return stamp.getTime() || 0;
  if (typeof stamp?.seconds === 'number') return stamp.seconds * 1000;
  const parsed = Date.parse(typeof stamp === 'string' ? stamp : '');
  return Number.isFinite(parsed) ? parsed : 0;
}

function mapAuditEvent(d) {
  const data = d.data() || {};
  const eventType = data.eventType || '';
  const change = Array.isArray(data.changes)
    ? data.changes.find((entry) => entry.field === 'assignment')
    : null;
  if (eventType === 'request.created') {
    return {
      id: `audit-${d.id}`,
      type: 'created',
      user: data.actorEmail || 'System',
      notes: data.reason || '',
      timestamp: data.createdAt,
    };
  }
  if (eventType === 'request.assigned' || eventType === 'request.reassigned') {
    return {
      id: `audit-${d.id}`,
      type: 'assignment',
      assigned_to: change?.newValue || '',
      assigned_by: data.actorEmail || '',
      user: data.actorEmail || '',
      notes: data.reason || '',
      timestamp: data.createdAt,
    };
  }
  return {
    id: `audit-${d.id}`,
    type: eventType || 'event',
    user: data.actorEmail || '',
    notes: data.reason || '',
    timestamp: data.createdAt,
  };
}

function mapCommunication(d) {
  const data = d.data() || {};
  return {
    id: `comm-${d.id}`,
    type: 'communication',
    kind: data.kind || 'follow_up',
    subject: data.subject || '',
    status: data.status || '',
    notes: data.errorMessage || '',
    user: data.createdBy || '',
    timestamp: data.createdAt,
  };
}

async function readSubcollection(parentRef, name) {
  const snap = await getDocs(collection(parentRef, name));
  return snap.docs;
}

/** One extra activity read so events saved on the legacy copy still show. */
async function readSiblingActivity(row) {
  const id = row?.id;
  if (!id) return [];
  const sibling = intakeCollectionName(row) === 'requests' ? 'tasks' : 'requests';
  try {
    const snap = await getDocs(collection(doc(db, sibling, id), 'activity'));
    return snap.docs.map((d) => ({ id: `legacy-${d.id}`, ...d.data() }));
  } catch {
    return [];
  }
}

/** Workflow activity, audit events, and messages, newest first. */
export async function fetchIntakeActivity(row, maxItems = 200) {
  if (!row?.id) return [];
  const parentRef = getIntakeDocRef(db, row);
  const [activityDocs, auditDocs, commDocs, siblingActivity] = await Promise.all([
    readSubcollection(parentRef, 'activity'),
    readSubcollection(parentRef, 'auditEvents'),
    readSubcollection(parentRef, 'communications'),
    readSiblingActivity(row),
  ]);
  return [
    ...activityDocs.map((d) => ({ id: d.id, ...d.data() })),
    ...auditDocs.map(mapAuditEvent),
    ...commDocs.map(mapCommunication),
    ...siblingActivity,
  ]
    .filter((item) => item && typeof item === 'object')
    .sort((a, b) => activityTime(b) - activityTime(a))
    .slice(0, maxItems);
}

function categoryFields(categoryTag, categoryName) {
  const tag = String(categoryTag || '').trim().toLowerCase();
  if (!tag || tag === 'other') {
    return { categoryTag: deleteField(), categoryName: deleteField() };
  }
  return {
    categoryTag: tag,
    categoryName: String(categoryName || tag).trim(),
  };
}

export async function saveRequestCategory({ row, categoryTag, categoryName, currentUserEmail }) {
  const requestRef = getIntakeDocRef(db, row);
  await updateDoc(requestRef, {
    ...categoryFields(categoryTag, categoryName),
    updated_at: serverTimestamp(),
    updated_by: currentUserEmail || '',
  });
}

export async function assignIntakeTask({
  row,
  assignedTo,
  assignedBy,
  notes = '',
  supportedBy = '',
  currentUserEmail,
  categoryTag,
  categoryName,
}) {
  const requestRef = getIntakeDocRef(db, row);
  const nextAssignee = String(assignedTo || '').trim().toLowerCase();
  let current = row;
  try {
    const snap = await getDoc(requestRef);
    if (snap.exists()) current = snap.data();
  } catch {
    /* fall back to the row the panel already has */
  }
  const previousAssignee = String(
    current?.assigned_to || current?.assignedTo || current?.assignment?.userEmail || ''
  )
    .trim()
    .toLowerCase();
  const reassignedFrom = previousAssignee && previousAssignee !== nextAssignee ? previousAssignee : '';
  const assigneeData = {
    assigned_to: assignedTo,
    assignedTo: assignedTo,
    previous_assignee: reassignedFrom || null,
    assigned_by: assignedBy || currentUserEmail,
    assignee_notes: notes,
    supported_by: supportedBy,
    assigned_date: serverTimestamp(),
    updated_at: serverTimestamp(),
    ...categoryFields(categoryTag, categoryName),
  };
  const batch = writeBatch(db);
  batch.set(requestRef, assigneeData, { merge: true });
  const activityRef = doc(collection(requestRef, 'activity'));
  batch.set(activityRef, {
    type: reassignedFrom ? 'reassignment' : 'assignment',
    assigned_to: assignedTo,
    previous_assignee: reassignedFrom || null,
    assigned_by: assigneeData.assigned_by,
    notes: notes || '',
    user: currentUserEmail || '',
    timestamp: serverTimestamp(),
  });
  bumpUserMetrics(batch, assignedTo, { totalAssigned: 1 });
  await batch.commit();
  await notifyRecipient({
    recipientEmail: assignedTo,
    title: `Assigned ${row.ticketNumber || row.row_id || 'a request'}`,
    body: notes || 'You were assigned this request.',
    requestId: row.id,
    ticketNumber: row.ticketNumber || row.row_id || '',
    actorEmail: currentUserEmail,
  });
  if (reassignedFrom) {
    await notifyRecipient({
      recipientEmail: reassignedFrom,
      title: `Reassigned ${row.ticketNumber || row.row_id || 'a request'}`,
      body: `This request is now with ${nextAssignee}.${notes ? ` Note: ${notes}` : ''}`,
      requestId: row.id,
      ticketNumber: row.ticketNumber || row.row_id || '',
      actorEmail: currentUserEmail,
    });
  }

  // Fire legacy assignment Catch Hook with a flat, Zapier-safe payload
  try {
    await notifyAssignmentZapier({
      row,
      assignedTo,
      assignedBy: assigneeData.assigned_by,
      notes,
      supportedBy,
      previousAssignee: reassignedFrom,
    });
  } catch (err) {
    console.warn('Assignment Zapier notify failed:', err.message);
  }

  return assigneeData;
}

/** The estimated days already saved on a request, or null. */
export function savedClosureDays(row) {
  const saved = Number.parseInt(String(row?.estimated_closure_days ?? row?.timeRequirementDays ?? '').trim(), 10);
  return Number.isInteger(saved) ? saved : null;
}

export async function updateIntakeTaskStatus({
  row,
  status,
  priority,
  estimatedClosureDays,
  estimatedClosureDate,
  triageSize,
  observation,
  currentUserEmail,
  implementationDocumentation,
  deferralReviewDate,
  participants,
}) {
  const requestRef = getIntakeDocRef(db, row);
  const prevStatus = getRequestStatus(row);
  const prevPriority = getRequestPriority(row);
  const days = Number.parseInt(String(estimatedClosureDays ?? '').trim(), 10);
  const hasDays = Number.isInteger(days);
  const daysChanged = hasDays && days !== savedClosureDays(row);
  const closureData = {
    request_status: status,
    request_priority: priority,
    triageSize,
    observation,
    status,
    priority,
    submission_date: new Date(),
    completion_schedule_set_by: currentUserEmail || '',
    updated_at: serverTimestamp(),
    updated_by: currentUserEmail || '',
  };
  // The due date moves only when someone changes the estimated days (or the
  // request never had one). Saving a priority or a note must not reset it.
  if (daysChanged) {
    Object.assign(closureData, {
      estimated_closure_days: days,
      timeRequirementDays: days,
      estimated_closure_date: estimatedClosureDate,
    });
  }
  const running = status === 'scoping' || status === 'wip';
  if (running && hasDays && (daysChanged || !row?.slaDueAt)) {
    Object.assign(closureData, slaFieldsFromDays(row, days));
  }

  if (implementationDocumentation !== undefined) {
    const { isValid, errors, normalized } = validateImplementationDocumentation(
      implementationDocumentation
    );
    if (!isValid) {
      throw new Error(firstImplementationDocError(errors) || 'Invalid implementation documentation');
    }
    closureData.implementationDocumentation = normalized;
  }

  const prevKey = normalizeTaskStatus(prevStatus);
  const pausing = status === 'on_hold' || status === 'deferred';
  const wasPaused = prevKey === 'on_hold' || prevKey === 'deferred';
  if (pausing) {
    closureData.pauseStartedAt = serverTimestamp();
    closureData.statusBeforePause = prevKey;
    if (status === 'on_hold') closureData.onHoldReason = observation || '';
    if (status === 'deferred') {
      closureData.deferralReason = observation || '';
      if (deferralReviewDate) closureData.deferralReviewDate = deferralReviewDate;
    }
  } else if (wasPaused) {
    closureData.pauseStartedAt = null;
  }
  if (status === 'solved' && prevKey !== 'solved') {
    closureData.solvedAt = serverTimestamp();
  } else if (prevKey === 'solved' && status !== 'solved') {
    closureData.solvedAt = null;
  }
  if (prevKey === 'solved' && status === 'wip') {
    closureData.reopenedAt = new Date().toISOString();
    closureData.reopenReason = observation || '';
  }

  if (participants !== undefined) {
    closureData.participants = await assertValidParticipants(participants, row);
  }

  const batch = writeBatch(db);
  batch.set(requestRef, canonicalRequestFields(closureData), { merge: true });
  const activityRef = doc(collection(requestRef, 'activity'));
  batch.set(activityRef, {
    type: 'status_update',
    fromStatus: prevStatus,
    toStatus: status,
    fromPriority: prevPriority,
    toPriority: priority,
    observation: observation || '',
    estimated_closure_days: hasDays ? days : savedClosureDays(row),
    ...(closureData.participants ? { participants: closureData.participants } : {}),
    user: currentUserEmail || '',
    timestamp: serverTimestamp(),
  });
  const assignee = row.assigned_to || row.assignedTo;
  if (assignee) {
    if (status === 'done' && prevStatus !== 'done' && prevStatus !== 'Done') {
      bumpUserMetrics(batch, assignee, { completed: 1 });
    }
    if (
      (status === 'in_progress' || status === 'In progress') &&
      !['in_progress', 'In progress', 'WIP'].includes(prevStatus)
    ) {
      bumpUserMetrics(batch, assignee, { inProgress: 1 });
    }
  }
  await batch.commit();
  await notifyRecipient({
    recipientEmail: assignee,
    title: `${row.ticketNumber || row.row_id || 'Request'} is now ${status}`,
    body: observation || `Status updated from ${prevStatus} to ${status}.`,
    requestId: row.id,
    ticketNumber: row.ticketNumber || row.row_id || '',
    actorEmail: currentUserEmail,
  });

  // Fire legacy status Catch Hook — never spread Firestore FieldValues into Zapier
  try {
    await notifyStatusZapier({
      row,
      status,
      priority,
      estimatedClosureDays,
      estimatedClosureDate,
      triageSize,
      observation,
      fromStatus: prevStatus,
      currentUserEmail,
    });
  } catch (err) {
    console.warn('Status Zapier notify failed:', err.message);
  }

  return closureData;
}

/**
 * Merge-only update for implementation documentation on an existing intake task.
 * Does not change status/priority or fire status Zapier events.
 */
export async function updateIntakeImplementationDocs({
  row,
  implementationDocumentation,
  currentUserEmail,
}) {
  const { isValid, errors, normalized } = validateImplementationDocumentation(
    implementationDocumentation
  );
  if (!isValid) {
    throw new Error(firstImplementationDocError(errors) || 'Invalid implementation documentation');
  }

  const requestRef = getIntakeDocRef(db, row);
  const batch = writeBatch(db);
  batch.set(
    requestRef,
    {
      implementationDocumentation: normalized,
      updated_at: serverTimestamp(),
      updated_by: currentUserEmail || '',
    },
    { merge: true }
  );
  const activityRef = doc(collection(requestRef, 'activity'));
  batch.set(activityRef, {
    type: 'implementation_docs_updated',
    user: currentUserEmail || '',
    timestamp: serverTimestamp(),
  });
  await batch.commit();
  return normalizeImplementationDocumentation(normalized);
}
