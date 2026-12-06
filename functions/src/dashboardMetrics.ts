/**
 * Dashboard counters live on metrics/app.
 * A request write adjusts the counter. A nightly pass (recountEverything)
 * recounts the queue, including overdue, which changes even when nobody edits a ticket.
 */
import { onDocumentWritten } from 'firebase-functions/v2/firestore';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { onRequest } from 'firebase-functions/v2/https';
import { logger } from 'firebase-functions';
import { getAuth, getDb, admin } from './shared/admin';
import { APP_ORIGINS } from './shared/cors';
import { requestIndexPatch } from './shared/requestPatch';
import { INDEX_SOURCE_FIELDS } from './shared/requestIndex';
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

/** Every field the nightly pass reads; nothing else is loaded. */
export const RECOUNT_FIELDS = [
  ...INDEX_SOURCE_FIELDS,
  'slaDueAt', 'estimated_closure_date', 'dueDate', 'estimatedClosureDate',
  'categoryTag', 'categoryName',
  'countries', 'country',
];
const RECOUNT_PAGE = 500;
const WRITE_BATCH = 400;

type CategoryCell = { categoryTag: string; categoryName: string; status: string; assignee: string; count: number };

/**
 * The nightly pass, in one scan read 500 requests at a time with only the
 * fields above, so memory stays flat however many requests there are:
 * 1. writes search/list fields that are missing or out of date,
 * 2. recounts the dashboard cards (including overdue),
 * 3. recounts categories, 4. recounts markets and departments.
 */
export async function recountEverything(): Promise<{ indexed: number; total: number; overdue: number }> {
  const db = getDb();
  const now = Date.now();
  const counts: Record<MetricKey, number> = { scoping: 0, wip: 0, on_hold: 0, deferred: 0, solved: 0, closed: 0 };
  const byPriority = { critical: 0, high: 0, medium: 0, low: 0 };
  const byCategory: Record<string, { name: string; count: number }> = { other: { name: 'Other', count: 0 } };
  const byStatus: Record<string, number> = {};
  const byAssignee: Record<string, number> = {};
  const cells = new Map<string, CategoryCell>();
  const places: FirebaseFirestore.DocumentData[] = [];
  let total = 0;
  let overdue = 0;
  let indexed = 0;

  let batch = db.batch();
  let pending = 0;
  const flush = async () => {
    if (!pending) return;
    await batch.commit();
    batch = db.batch();
    pending = 0;
  };

  let last: FirebaseFirestore.QueryDocumentSnapshot | undefined;
  for (;;) {
    let page = db
      .collection('requests')
      .orderBy(admin.firestore.FieldPath.documentId())
      .select(...RECOUNT_FIELDS)
      .limit(RECOUNT_PAGE);
    if (last) page = page.startAfter(last);
    const snap = await page.get();

    for (const doc of snap.docs) {
      const data = doc.data();
      total += 1;

      const patch = requestIndexPatch(data);
      if (patch) {
        batch.update(doc.ref, patch as FirebaseFirestore.UpdateData<FirebaseFirestore.DocumentData>);
        pending += 1;
        indexed += 1;
        if (pending >= WRITE_BATCH) await flush();
      }

      const status = metricKey(data.status);
      counts[status] += 1;
      byPriority[priorityKey(data.priority)] += 1;
      const due = dueMillis(data);
      if (isOpen(status) && due > 0 && due < now) overdue += 1;

      const category = categoryOf(data);
      const categoryStatus = metricKey(data.status || data.request_status);
      const assignee = assigneeOf(data);
      if (!byCategory[category.tag]) byCategory[category.tag] = { name: category.name, count: 0 };
      byCategory[category.tag].count += 1;
      byStatus[categoryStatus] = (byStatus[categoryStatus] || 0) + 1;
      byAssignee[assignee] = (byAssignee[assignee] || 0) + 1;
      const key = `${category.tag}|${categoryStatus}|${assignee}`;
      const cell = cells.get(key) || {
        categoryTag: category.tag,
        categoryName: category.name,
        status: categoryStatus,
        assignee,
        count: 0,
      };
      cell.count += 1;
      cells.set(key, cell);

      places.push({
        status: data.status,
        request_status: data.request_status,
        countries: data.countries,
        country: data.country,
        department: data.department,
        departments: data.departments,
      });
    }

    if (snap.size < RECOUNT_PAGE) break;
    last = snap.docs[snap.size - 1];
  }
  await flush();

  const updatedAt = admin.firestore.FieldValue.serverTimestamp();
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
    updatedAt,
  });

  const markets = buildBreakdown(places, marketsOf);
  const departments = buildBreakdown(places, departmentsOf);
  const reports = db.batch();
  reports.set(db.collection('metrics').doc('categories'), {
    total,
    byCategory,
    byStatus,
    byAssignee,
    rows: [...cells.values()],
    updatedAt,
  });
  reports.set(db.collection('metrics').doc('markets'), { ...markets, updatedAt });
  reports.set(db.collection('metrics').doc('departments'), { ...departments, updatedAt });
  await reports.commit();

  logger.info('nightly_recount', {
    total,
    overdue,
    indexed,
    other: byCategory.other.count,
    markets: markets.rows.length,
    departments: departments.rows.length,
  });
  return { indexed, total, overdue };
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
    await recountEverything();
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
      const result = await recountEverything();
      res.status(200).json({ ok: true, ...result });
    } catch (err) {
      const status =
        err && typeof err === 'object' && 'status' in err ? Number((err as { status: number }).status) : 500;
      logger.warn('metrics_recount_rejected', { status });
      res.status(status || 500).json({ ok: false, error: status >= 500 ? 'Recount failed' : 'Unauthorized' });
    }
  }
);
