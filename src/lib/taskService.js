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
} from 'firebase/firestore';
import { db } from '../../firebaseConfig';
import {
  DEFAULT_CONVERSION_CRITERIA,
  PRIMARY_INTAKE_COLLECTION,
  INTAKE_COLLECTIONS,
} from '../constants/catalog';
import { normalizeIntakeDoc, checkConversionCriteria } from './taskAdapter';
import { queueZapierEvent, notifyAssignmentZapier, notifyStatusZapier } from './zapier';
import { getIntakeDocRef, canonicalRequestFields, getRequestStatus, getRequestPriority } from '../utils/requestUtils';
import { requestStatusDeltas, priorityDeltas, bumpAppMetrics, bumpUserMetrics } from './firestore/metrics';
import { normalizeImplementationDocumentation } from '../constants/implementationDocs';
import {
  validateImplementationDocumentation,
  firstImplementationDocError,
} from '../utils/implementationDocsValidation';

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

/** Load intake from `tasks` and legacy `requests`, de-dupe by id */
export async function fetchIntakeTasks(max = 500) {
  const results = [];
  const seen = new Set();

  for (const colName of INTAKE_COLLECTIONS) {
    try {
      const q = query(collection(db, colName), limit(max));
      const snap = await getDocs(q);
      snap.docs.forEach((d) => {
        if (seen.has(d.id)) return;
        seen.add(d.id);
        results.push(normalizeIntakeDoc(d.id, d.data(), colName));
      });
    } catch (err) {
      console.warn(`Could not read ${colName}:`, err.message);
    }
  }

  results.sort((a, b) => {
    const ta = a.createdAt?.getTime?.() || 0;
    const tb = b.createdAt?.getTime?.() || 0;
    return tb - ta;
  });
  return results;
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
 * Convert intake task → project (README §7 convertToProject).
 * Works on `tasks` or legacy `requests` via sourceCollection.
 */
export async function convertToProject({
  task,
  userId,
  projectManager,
  teamMembers = [],
  templatePhases = null,
}) {
  if (!task?.id) throw new Error('Invalid task');
  if (task.isProject || task.projectId || task.linkedProjectId) {
    throw new Error('This task is already linked to a project');
  }

  const settings = await getAppSettings();
  const criteria = settings.conversionCriteria || DEFAULT_CONVERSION_CRITERIA;
  const { suggest, criteriaMet } = checkConversionCriteria(task, criteria);
  if (!suggest && criteriaMet.length === 0) {
    // Soft gate: still allow admin convert, but surface criteria
    console.info('Conversion criteria not met:', criteria);
  }

  const sourceCollection = task._sourceCollection || TASKS_COL;
  const taskRef = doc(db, sourceCollection, task.id);
  const batch = writeBatch(db);
  const projectRef = doc(collection(db, PROJECTS_COL));

  const name = task.title || generateTitle(task.description);
  batch.set(projectRef, {
    name,
    projectName: name,
    description: task.description || '',
    projectDescription: task.description || '',
    originalTaskId: task.id,
    originRequestId: task.id,
    status: 'active',
    projectStatus: 'Open',
    phase: 'planning',
    projectManager: projectManager || task.assignedTo || userId,
    teamMembers: [
      projectManager || task.assignedTo || userId,
      ...teamMembers.filter((id) => id !== projectManager),
    ].filter(Boolean),
    projectLeads: [projectManager || task.assignedTo].filter(Boolean),
    projectMembers: teamMembers,
    startDate: serverTimestamp(),
    projectStartDate: new Date().toISOString().slice(0, 10),
    targetEndDate: task.dueDate || null,
    projectDueDate: task.dueDate
      ? new Date(task.dueDate).toISOString().slice(0, 10)
      : '',
    systemsInvolved: task.systemsInvolved || [],
    departments: task.department ? [task.department] : [],
    countries: task.countries || [],
    stats: {
      phaseCount: 0,
      openPhases: 0,
      completedPhases: 0,
      overduePhases: 0,
      taskCount: 0,
    },
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    addedBy: userId,
  });

  batch.update(taskRef, {
    isProject: true,
    projectId: projectRef.id,
    linkedProjectId: projectRef.id,
    status: 'approved',
    request_status: 'Approved',
    triageSize: 'large',
    suggestConversion: false,
    conversionCriteriaMet: criteriaMet,
    promotedAt: serverTimestamp(),
    promotedBy: userId,
    updatedAt: serverTimestamp(),
  });

  // Optional starter project task
  const ptRef = doc(collection(db, PROJECT_TASKS_COL));
  batch.set(ptRef, {
    projectId: projectRef.id,
    title: 'Kickoff / planning',
    description: 'Initial planning checklist from converted task',
    assignedTo: projectManager || task.assignedTo || null,
    status: 'new',
    dueDate: task.dueDate || null,
    estimatedHours: task.estimatedHours || 0,
    actualHours: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  if (templatePhases?.length) {
    // reserved for phase template expansion
  }

  await batch.commit();
  await logActivity('task', task.id, 'converted', userId, {
    projectId: projectRef.id,
    projectName: name,
    criteriaMet,
  });
  await queueZapierEvent('task_converted', {
    taskId: task.id,
    projectId: projectRef.id,
    projectName: name,
  });

  return { projectId: projectRef.id, projectName: name };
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

/** One-shot activity feed for intake task panel (bounded reads). */
export async function fetchIntakeActivity(row, maxItems = 20) {
  if (!row?.id) return [];
  try {
    const parentRef = getIntakeDocRef(db, row);
    const q = query(
      collection(parentRef, 'activity'),
      orderBy('timestamp', 'desc'),
      limit(maxItems)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch {
    try {
      const parentRef = getIntakeDocRef(db, row);
      const snap = await getDocs(collection(parentRef, 'activity'));
      return snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => {
          const ta = a.timestamp?.toMillis?.() || 0;
          const tb = b.timestamp?.toMillis?.() || 0;
          return tb - ta;
        })
        .slice(0, maxItems);
    } catch {
      return [];
    }
  }
}

export async function assignIntakeTask({ row, assignedTo, assignedBy, notes = '', supportedBy = '', currentUserEmail }) {
  const requestRef = getIntakeDocRef(db, row);
  const assigneeData = {
    assigned_to: assignedTo,
    assigned_by: assignedBy || currentUserEmail,
    assignee_notes: notes,
    supported_by: supportedBy,
    assigned_date: serverTimestamp(),
    updated_at: serverTimestamp(),
  };
  const batch = writeBatch(db);
  batch.set(requestRef, assigneeData, { merge: true });
  const activityRef = doc(collection(requestRef, 'activity'));
  batch.set(activityRef, {
    type: 'assignment',
    assigned_to: assignedTo,
    assigned_by: assigneeData.assigned_by,
    user: currentUserEmail || '',
    timestamp: serverTimestamp(),
  });
  bumpUserMetrics(batch, assignedTo, { totalAssigned: 1 });
  await batch.commit();

  // Fire legacy assignment Catch Hook with a flat, Zapier-safe payload
  try {
    await notifyAssignmentZapier({
      row,
      assignedTo,
      assignedBy: assigneeData.assigned_by,
      notes,
      supportedBy,
    });
  } catch (err) {
    console.warn('Assignment Zapier notify failed:', err.message);
  }

  return assigneeData;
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
}) {
  const requestRef = getIntakeDocRef(db, row);
  const prevStatus = getRequestStatus(row);
  const prevPriority = getRequestPriority(row);
  const closureData = {
    estimated_closure_days: estimatedClosureDays,
    estimated_closure_date: estimatedClosureDate,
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

  if (implementationDocumentation !== undefined) {
    const { isValid, errors, normalized } = validateImplementationDocumentation(
      implementationDocumentation
    );
    if (!isValid) {
      throw new Error(firstImplementationDocError(errors) || 'Invalid implementation documentation');
    }
    closureData.implementationDocumentation = normalized;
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
    user: currentUserEmail || '',
    timestamp: serverTimestamp(),
  });
  const metricDeltas = {
    ...requestStatusDeltas(prevStatus, status),
    ...priorityDeltas(prevPriority, priority),
  };
  bumpAppMetrics(batch, metricDeltas);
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
