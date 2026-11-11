import {
  doc,
  getDoc,
  setDoc,
  writeBatch,
  increment,
  serverTimestamp,
} from 'firebase/firestore';
import { db } from '../../../firebaseConfig';

export const METRICS_APP_DOC = 'metrics/app';

export const DEFAULT_APP_METRICS = {
  version: 1,
  projects: {
    total: 0,
    open: 0,
    inProgress: 0,
    completed: 0,
    archived: 0,
    overdue: 0,
  },
  requests: {
    total: 0,
    open: 0,
    scoping: 0,
    wip: 0,
    complete: 0,
    onHold: 0,
    deferred: 0,
    overdue: 0,
    byPriority: { critical: 0, high: 0, medium: 0, low: 0 },
  },
  users: { active: 0, preEnrolled: 0 },
  last30Days: { requestsCreated: 0, requestsCompleted: 0 },
};

const PROJECT_STATUS_MAP = {
  open: 'open',
  'in-progress': 'inProgress',
  'in progress': 'inProgress',
  completed: 'completed',
  archived: 'archived',
};

const REQUEST_STATUS_MAP = {
  open: 'open',
  new: 'open',
  scoping: 'scoping',
  in_review: 'scoping',
  'in review': 'scoping',
  approved: 'scoping',
  wip: 'wip',
  'work in progress': 'wip',
  in_progress: 'wip',
  'in progress': 'wip',
  testing: 'wip',
  complete: 'solved',
  completed: 'solved',
  done: 'solved',
  solved: 'solved',
  'on-hold': 'on_hold',
  'on hold': 'on_hold',
  on_hold: 'on_hold',
  cancelled: 'deferred',
  canceled: 'deferred',
  deferred: 'deferred',
};

const PRIORITY_MAP = {
  critical: 'critical',
  high: 'high',
  medium: 'medium',
  low: 'low',
};

export function normalizeProjectStatus(raw) {
  return PROJECT_STATUS_MAP[String(raw || 'open').toLowerCase()] || 'open';
}

export function normalizeRequestStatus(raw) {
  return REQUEST_STATUS_MAP[String(raw || 'open').toLowerCase()] || 'open';
}

export function normalizePriority(raw) {
  return PRIORITY_MAP[String(raw || 'medium').toLowerCase()] || 'medium';
}

export function getAppMetricsRef() {
  return doc(db, 'metrics', 'app');
}

export function getUserMetricsRef(email) {
  const key = String(email || '').toLowerCase().replace(/[^a-z0-9]/g, '_');
  return doc(db, 'metrics', `user_${key}`);
}

export async function ensureAppMetrics() {
  const ref = getAppMetricsRef();
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    await setDoc(ref, { ...DEFAULT_APP_METRICS, updatedAt: serverTimestamp() });
    return { ...DEFAULT_APP_METRICS };
  }
  return { ...DEFAULT_APP_METRICS, ...snap.data() };
}

export async function fetchAppMetrics() {
  const ref = getAppMetricsRef();
  const snap = await getDoc(ref);
  if (!snap.exists()) return null;
  return snap.data();
}

/** Add metric bumps to an existing writeBatch */
export function bumpAppMetrics(batch, deltas) {
  const ref = getAppMetricsRef();
  const updates = { updatedAt: serverTimestamp() };
  Object.entries(deltas).forEach(([path, value]) => {
    if (value !== 0) updates[path] = increment(value);
  });
  batch.set(ref, updates, { merge: true });
}

export function projectStatusDeltas(fromStatus, toStatus) {
  const from = fromStatus != null && fromStatus !== ''
    ? normalizeProjectStatus(fromStatus)
    : null;
  const to = normalizeProjectStatus(toStatus);
  const deltas = {};
  if (from === to && from !== null) return deltas;

  const dec = (key) => {
    deltas[`projects.${key}`] = (deltas[`projects.${key}`] || 0) - 1;
  };
  const inc = (key) => {
    deltas[`projects.${key}`] = (deltas[`projects.${key}`] || 0) + 1;
  };

  if (from) dec(from);
  if (to) inc(to);
  return deltas;
}

export function requestStatusDeltas(fromStatus, toStatus) {
  const from = fromStatus != null && fromStatus !== ''
    ? normalizeRequestStatus(fromStatus)
    : null;
  const to = normalizeRequestStatus(toStatus);
  const deltas = {};
  if (from === to && from !== null) return deltas;

  const dec = (key) => {
    deltas[`requests.${key}`] = (deltas[`requests.${key}`] || 0) - 1;
  };
  const inc = (key) => {
    deltas[`requests.${key}`] = (deltas[`requests.${key}`] || 0) + 1;
  };

  if (from) dec(from);
  if (to) inc(to);

  if (to === 'complete') {
    deltas['last30Days.requestsCompleted'] =
      (deltas['last30Days.requestsCompleted'] || 0) + 1;
  }
  return deltas;
}

export function priorityDeltas(fromPriority, toPriority) {
  const from = normalizePriority(fromPriority);
  const to = normalizePriority(toPriority);
  const deltas = {};
  if (from === to) return deltas;
  if (from) deltas[`requests.byPriority.${from}`] = -1;
  if (to) deltas[`requests.byPriority.${to}`] = 1;
  return deltas;
}

export function bumpUserMetrics(batch, email, deltas) {
  if (!email) return;
  const ref = getUserMetricsRef(email);
  const updates = { email, updatedAt: serverTimestamp() };
  Object.entries(deltas).forEach(([key, value]) => {
    if (value !== 0) updates[key] = increment(value);
  });
  batch.set(ref, updates, { merge: true });
}

export async function reconcileAppMetricsFromCollections() {
  const { collection, getDocs } = await import('firebase/firestore');
  const [projectsSnap, requestsSnap, usersSnap, preSnap] = await Promise.all([
    getDocs(collection(db, 'projects')),
    getDocs(collection(db, 'requests')),
    getDocs(collection(db, 'users')),
    getDocs(collection(db, 'preEnrolledUsers')),
  ]);

  const metrics = structuredClone(DEFAULT_APP_METRICS);

  projectsSnap.docs.forEach((d) => {
    const s = normalizeProjectStatus(d.data().projectStatus);
    metrics.projects.total += 1;
    metrics.projects[s] = (metrics.projects[s] || 0) + 1;
  });

  requestsSnap.docs.forEach((d) => {
    const data = d.data();
    const status = normalizeRequestStatus(data.status || data.request_status);
    const priority = normalizePriority(data.priority || data.request_priority);
    metrics.requests.total += 1;
    metrics.requests[status] = (metrics.requests[status] || 0) + 1;
    metrics.requests.byPriority[priority] =
      (metrics.requests.byPriority[priority] || 0) + 1;
  });

  metrics.users.active = usersSnap.size;
  metrics.users.preEnrolled = preSnap.size;

  await setDoc(getAppMetricsRef(), {
    ...metrics,
    updatedAt: serverTimestamp(),
  });
  return metrics;
}
