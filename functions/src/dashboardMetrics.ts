/**
 * Dashboard counters live on metrics/app.
 * A request write adjusts the counter. A nightly pass recounts the queue,
 * including overdue, which changes even when nobody edits a ticket.
 */
import { onDocumentWritten } from 'firebase-functions/v2/firestore';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { onRequest } from 'firebase-functions/v2/https';
import { logger } from 'firebase-functions';
import { getAuth, getDb, admin } from './shared/admin';
import { APP_ORIGINS } from './shared/cors';
import { backfillRequestIndex } from './requestIndex';
import { buildBreakdown, departmentsOf, marketsOf } from './shared/breakdown';

const METRIC_KEYS = ['scoping', 'wip', 'on_hold', 'deferred', 'solved', 'closed'] as const;
type MetricKey = (typeof METRIC_KEYS)[number];

function metricKey(status: unknown): MetricKey {
  const raw = String(status || '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
  if (raw === 'wip' || raw === 'in_progress' || raw === 'testing') return 'wip';
  if (raw === 'on_hold') return 'on_hold';
  if (raw === 'deferred' || raw === 'cancelled' || raw === 'canceled') return 'deferred';
  if (raw === 'solved' || raw === 'done' || raw === 'complete' || raw === 'completed') return 'solved';
  if (raw === 'closed') return 'closed';
  return 'scoping';
}

function priorityKey(priority: unknown): 'critical' | 'high' | 'medium' | 'low' {
  const raw = String(priority || 'medium').trim().toLowerCase();
  if (raw === 'critical' || raw === 'high' || raw === 'low') return raw;
  return 'medium';
}

function dueMillis(data: FirebaseFirestore.DocumentData): number {
  const sla = data.slaDueAt;
  if (sla?.toMillis) return sla.toMillis();
  const raw = data.estimated_closure_date || data.dueDate || data.estimatedClosureDate;
  const parsed = Date.parse(String(raw || ''));
  return Number.isFinite(parsed) ? parsed : 0;
}

function isOpen(status: MetricKey): boolean {
  return status === 'scoping' || status === 'wip';
}

async function ensureMetricsDoc(): Promise<FirebaseFirestore.DocumentReference> {
  const ref = getDb().collection('metrics').doc('app');
  const snap = await ref.get();
  if (!snap.exists) {
    await ref.set({
      requests: {
        total: 0,
        scoping: 0,
        wip: 0,
        on_hold: 0,
        deferred: 0,
        solved: 0,
        closed: 0,
        complete: 0,
        overdue: 0,
        byPriority: { critical: 0, high: 0, medium: 0, low: 0 },
      },
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    });
  }
  return ref;
}

async function applyIncrements(updates: Record<string, FirebaseFirestore.FieldValue>): Promise<void> {
  if (!Object.keys(updates).length) return;
  const ref = await ensureMetricsDoc();
  updates.updatedAt = admin.firestore.FieldValue.serverTimestamp();
  await ref.update(updates);
}

/** Create, status change, priority change, and delete keep the counters current. */
export const onRequestMetrics = onDocumentWritten(
  {
    document: 'requests/{requestId}',
    region: 'us-central1',
    timeoutSeconds: 60,
    memory: '256MiB',
  },
  async (event) => {
    const before = event.data?.before?.data();
    const after = event.data?.after?.data();
    const inc = admin.firestore.FieldValue.increment;
    const updates: Record<string, FirebaseFirestore.FieldValue> = {};

    if (!before && after) {
      updates['requests.total'] = inc(1);
      updates[`requests.${metricKey(after.status)}`] = inc(1);
      updates[`requests.byPriority.${priorityKey(after.priority)}`] = inc(1);
    } else if (before && !after) {
      updates['requests.total'] = inc(-1);
      updates[`requests.${metricKey(before.status)}`] = inc(-1);
      updates[`requests.byPriority.${priorityKey(before.priority)}`] = inc(-1);
    } else if (before && after) {
      const from = metricKey(before.status);
      const to = metricKey(after.status);
      if (from !== to) {
        updates[`requests.${from}`] = inc(-1);
        updates[`requests.${to}`] = inc(1);
        if (to === 'solved') updates['requests.complete'] = inc(1);
        if (from === 'solved') updates['requests.complete'] = inc(-1);
      }
      const fromPriority = priorityKey(before.priority);
      const toPriority = priorityKey(after.priority);
      if (fromPriority !== toPriority) {
        updates[`requests.byPriority.${fromPriority}`] = inc(-1);
        updates[`requests.byPriority.${toPriority}`] = inc(1);
      }
    }

    if (!Object.keys(updates).length) return;
    await applyIncrements(updates);
    logger.info('request_metrics_adjusted', { requestId: event.params.requestId });
  }
);

/** Absolute recount so a missed increment cannot drift the cards. */
export async function recountRequestMetrics(): Promise<{ total: number; overdue: number }> {
  const snap = await getDb()
    .collection('requests')
    .select('status', 'priority', 'slaDueAt', 'estimated_closure_date', 'dueDate', 'estimatedClosureDate')
    .get();

  const counts: Record<MetricKey, number> = {
    scoping: 0,
    wip: 0,
    on_hold: 0,
    deferred: 0,
    solved: 0,
    closed: 0,
  };
  const byPriority = { critical: 0, high: 0, medium: 0, low: 0 };
  let overdue = 0;
  const now = Date.now();

  snap.docs.forEach((doc) => {
    const data = doc.data();
    const status = metricKey(data.status);
    counts[status] += 1;
    byPriority[priorityKey(data.priority)] += 1;
    const due = dueMillis(data);
    if (isOpen(status) && due > 0 && due < now) overdue += 1;
  });

  const total = snap.size;
  const ref = await ensureMetricsDoc();
  await ref.update({
    'requests.total': total,
    'requests.scoping': counts.scoping,
    'requests.wip': counts.wip,
    'requests.on_hold': counts.on_hold,
    'requests.deferred': counts.deferred,
    'requests.solved': counts.solved,
    'requests.closed': counts.closed,
    'requests.complete': counts.solved,
    'requests.overdue': overdue,
    'requests.byPriority.critical': byPriority.critical,
    'requests.byPriority.high': byPriority.high,
    'requests.byPriority.medium': byPriority.medium,
    'requests.byPriority.low': byPriority.low,
    'requests.open': admin.firestore.FieldValue.delete(),
    'requests.onHold': admin.firestore.FieldValue.delete(),
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  });

  logger.info('dashboard_metrics_recounted', { total, overdue });
  return { total, overdue };
}

const UNCATEGORIZED_TAG = 'other';

function categoryOf(data: FirebaseFirestore.DocumentData): { tag: string; name: string } {
  const tag = String(data.categoryTag || '').trim().toLowerCase();
  if (!tag || tag === UNCATEGORIZED_TAG) return { tag: UNCATEGORIZED_TAG, name: 'Other' };
  const name = String(data.categoryName || tag).trim() || tag;
  return { tag, name };
}

function assigneeOf(data: FirebaseFirestore.DocumentData): string {
  const assignment = data.assignment;
  const nested =
    assignment && typeof assignment === 'object' && 'userEmail' in assignment
      ? String(assignment.userEmail || '')
      : '';
  const email = String(data.assigned_to || data.assignedTo || nested || '').trim().toLowerCase();
  return email || 'unassigned';
}

/** Absolute counts by category, status, and assignee. Missing categories count as Other. */
export async function recountCategoryMetrics() {
  const snap = await getDb()
    .collection('requests')
    .select('status', 'request_status', 'categoryTag', 'categoryName', 'assigned_to', 'assignedTo', 'assignment')
    .get();

  const byCategory: Record<string, { name: string; count: number }> = {
    other: { name: 'Other', count: 0 },
  };
  const byStatus: Record<string, number> = {};
  const byAssignee: Record<string, number> = {};
  const cells = new Map<
    string,
    { categoryTag: string; categoryName: string; status: string; assignee: string; count: number }
  >();

  snap.forEach((docSnap) => {
    const data = docSnap.data();
    const category = categoryOf(data);
    const status = metricKey(data.status || data.request_status);
    const assignee = assigneeOf(data);
    if (!byCategory[category.tag]) byCategory[category.tag] = { name: category.name, count: 0 };
    byCategory[category.tag].count += 1;
    byStatus[status] = (byStatus[status] || 0) + 1;
    byAssignee[assignee] = (byAssignee[assignee] || 0) + 1;
    const key = `${category.tag}|${status}|${assignee}`;
    const cell = cells.get(key) || {
      categoryTag: category.tag,
      categoryName: category.name,
      status,
      assignee,
      count: 0,
    };
    cell.count += 1;
    cells.set(key, cell);
  });

  await getDb().collection('metrics').doc('categories').set({
    total: snap.size,
    byCategory,
    byStatus,
    byAssignee,
    rows: [...cells.values()],
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  });

  logger.info('category_metrics_recounted', { total: snap.size, other: byCategory.other.count });
}

/** Counts by market and by department, by status, from one scan of the requests. */
export async function recountMarketDepartmentMetrics() {
  const snap = await getDb()
    .collection('requests')
    .select('status', 'request_status', 'countries', 'country', 'department', 'departments')
    .get();
  const docs = snap.docs.map((d) => d.data());
  const markets = buildBreakdown(docs, marketsOf);
  const departments = buildBreakdown(docs, departmentsOf);
  const updatedAt = admin.firestore.FieldValue.serverTimestamp();

  const batch = getDb().batch();
  batch.set(getDb().collection('metrics').doc('markets'), { ...markets, updatedAt });
  batch.set(getDb().collection('metrics').doc('departments'), { ...departments, updatedAt });
  await batch.commit();

  logger.info('market_department_metrics_recounted', {
    total: snap.size,
    markets: markets.rows.length,
    departments: departments.rows.length,
  });
}

/** Once a day, after the working day in Nairobi. */
export const recomputeDashboardMetrics = onSchedule(
  {
    schedule: 'every day 21:00',
    timeZone: 'Africa/Nairobi',
    region: 'us-central1',
    timeoutSeconds: 180,
    memory: '256MiB',
  },
  async () => {
    await backfillRequestIndex();
    await recountRequestMetrics();
    await recountCategoryMetrics();
    await recountMarketDepartmentMetrics();
  }
);

async function assertActiveAdmin(authorization: string): Promise<string> {
  const token = authorization.replace(/^Bearer\s+/i, '').trim();
  if (!token) throw Object.assign(new Error('Missing ID token'), { status: 401 });
  const decoded = await getAuth().verifyIdToken(token);
  const email = String(decoded.email || '').trim().toLowerCase();
  if (!email) throw Object.assign(new Error('Unauthorized'), { status: 401 });
  const snap = await getDb().collection('users').doc(email).get();
  const data = snap.data() || {};
  const role = String(data.role || '').toLowerCase();
  const status = String(data.status || '').toLowerCase();
  const active = snap.exists && data.isActive !== false && status !== 'disabled' && status !== 'deactivated';
  if (!active || (role !== 'admin' && role !== 'administrator')) {
    throw Object.assign(new Error('Forbidden'), { status: 403 });
  }
  return email;
}

/** Same recount as the nightly job, run on demand from Settings by an administrator. */
export const recomputeMetricsNow = onRequest(
  {
    region: 'us-central1',
    invoker: 'public',
    cors: APP_ORIGINS,
    timeoutSeconds: 180,
    memory: '256MiB',
  },
  async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).send('Method Not Allowed');
      return;
    }
    try {
      await assertActiveAdmin(req.get('authorization') || '');
      const indexed = await backfillRequestIndex();
      const result = await recountRequestMetrics();
      await recountCategoryMetrics();
      await recountMarketDepartmentMetrics();
      res.status(200).json({ ok: true, indexed, ...result });
    } catch (err) {
      const status =
        err && typeof err === 'object' && 'status' in err ? Number((err as { status: number }).status) : 500;
      logger.warn('metrics_recount_rejected', { status });
      res.status(status || 500).json({ ok: false, error: status >= 500 ? 'Recount failed' : 'Unauthorized' });
    }
  }
);
