/**
 * SLA reminders, deferral reviews, weekly digest (README Phase 11).
 * Pages through every matching request; paused statuses skip ordinary due reminders.
 */
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { logger } from 'firebase-functions';
import { getDb, admin } from './shared/admin';
import { reminderPayload } from './shared/reminderPayload';

const PAGE = 100;
const MAX_SCAN = 2000;
const DUE_SOON_MS = 24 * 60 * 60 * 1000;

function isPaused(status: string): boolean {
  return status === 'on_hold' || status === 'deferred';
}

function isStopped(status: string): boolean {
  return status === 'solved' || status === 'closed';
}

async function forEachRequest(
  base: admin.firestore.Query,
  visit: (doc: admin.firestore.QueryDocumentSnapshot) => Promise<void>
): Promise<number> {
  let scanned = 0;
  let last: admin.firestore.QueryDocumentSnapshot | undefined;
  while (scanned < MAX_SCAN) {
    let page = base.orderBy(admin.firestore.FieldPath.documentId()).limit(PAGE);
    if (last) page = page.startAfter(last);
    const snap = await page.get();
    for (const doc of snap.docs) {
      scanned += 1;
      await visit(doc);
    }
    if (snap.size < PAGE) break;
    last = snap.docs[snap.size - 1];
  }
  if (scanned >= MAX_SCAN) logger.warn('request_scan_capped', { scanned });
  return scanned;
}

async function enqueueReminder(opts: {
  requestId: string;
  ticketNumber: string;
  kind: string;
  dedupeKey: string;
  payload: Record<string, unknown>;
}): Promise<boolean> {
  const ref = getDb().collection('webhookOutbox').doc(opts.dedupeKey);
  const existing = await ref.get();
  if (existing.exists) return false;
  await ref.set({
    schemaVersion: 1,
    eventType: opts.kind,
    destination: 'sla',
    requestId: opts.requestId,
    ticketNumber: opts.ticketNumber,
    payload: opts.payload,
    status: 'pending',
    attempts: 0,
    nextRetryAt: admin.firestore.FieldValue.serverTimestamp(),
    leaseOwner: null,
    leaseExpiresAt: null,
    lastError: null,
    createdAt: admin.firestore.FieldValue.serverTimestamp(),
  });
  return true;
}

/** Every 15 minutes — due-soon and due reminders (once each via dedupe keys). */
export const processSlaReminders = onSchedule(
  {
    schedule: 'every 15 minutes',
    region: 'us-central1',
    timeoutSeconds: 120,
    memory: '256MiB',
  },
  async () => {
    const now = Date.now();
    let created = 0;
    const scanned = await forEachRequest(
      getDb().collection('requests').where('status', 'in', ['scoping', 'wip']),
      async (doc) => {
        const data = doc.data();
        const status = String(data.status || '');
        if (isPaused(status) || isStopped(status)) return;
        const due = data.slaDueAt as admin.firestore.Timestamp | undefined;
        if (!due || typeof due.toMillis !== 'function') return;
        const dueMs = due.toMillis();
        const ticketNumber = String(data.ticketNumber || doc.id);
        const reminder = dueMs <= now ? 'due' : dueMs - now <= DUE_SOON_MS ? 'due_soon' : '';
        if (!reminder) return;
        const ok = await enqueueReminder({
          requestId: doc.id,
          ticketNumber,
          kind: `sla.${reminder}`,
          dedupeKey: `${doc.id}:sla:${reminder}:${dueMs}`,
          payload: reminderPayload(doc.id, data, reminder, `sla.${reminder}`),
        });
        if (ok) created += 1;
      }
    );
    logger.info('sla_reminders', { scanned, created });
  }
);

/** Daily deferral review reminders (review date is a Nairobi calendar day). */
export const processDeferralReviews = onSchedule(
  {
    schedule: 'every day 08:00',
    timeZone: 'Africa/Nairobi',
    region: 'us-central1',
    timeoutSeconds: 120,
  },
  async () => {
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Nairobi' }).format(new Date());
    let created = 0;
    const scanned = await forEachRequest(
      getDb().collection('requests').where('status', '==', 'deferred'),
      async (doc) => {
        const data = doc.data();
        const review = data.deferralReviewDate;
        if (!review) return;
        const reviewDay =
          typeof review?.toDate === 'function'
            ? new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Nairobi' }).format(review.toDate())
            : String(review).slice(0, 10);
        if (reviewDay !== today) return;
        const ticketNumber = String(data.ticketNumber || doc.id);
        const ok = await enqueueReminder({
          requestId: doc.id,
          ticketNumber,
          kind: 'sla.deferral_review',
          dedupeKey: `${doc.id}:deferral:${today}`,
          payload: reminderPayload(doc.id, data, 'deferral_review', 'sla.deferral_review'),
        });
        if (ok) created += 1;
      }
    );
    logger.info('deferral_reviews', { scanned, created });
  }
);

/** Weekly digest — Scoping snapshot + Solved in the last 7 days */
export const processWeeklyDigest = onSchedule(
  {
    schedule: 'every monday 09:00',
    timeZone: 'Africa/Nairobi',
    region: 'us-central1',
    timeoutSeconds: 180,
  },
  async () => {
    const scopingIds: string[] = [];
    await forEachRequest(
      getDb().collection('requests').where('status', '==', 'scoping'),
      async (doc) => {
        scopingIds.push(doc.id);
      }
    );

    const weekAgo = admin.firestore.Timestamp.fromMillis(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const solvedSnap = await getDb()
      .collection('requests')
      .where('solvedAt', '>=', weekAgo)
      .limit(MAX_SCAN)
      .get();
    const solvedIds = solvedSnap.docs
      .filter((d) => String(d.data().status || '') === 'solved')
      .map((d) => d.id);

    const digestKey = `digest:${new Date().toISOString().slice(0, 10)}`;
    const ref = getDb().collection('webhookOutbox').doc(digestKey);
    if ((await ref.get()).exists) {
      logger.info('weekly_digest_skipped_duplicate');
      return;
    }
    await ref.set({
      schemaVersion: 1,
      eventType: 'digest.weekly',
      destination: 'digest',
      payload: {
        event: 'digest.weekly',
        scopingCount: scopingIds.length,
        scopingIds: scopingIds.slice(0, 50).join(', '),
        solvedCount: solvedIds.length,
        solvedIds: solvedIds.slice(0, 50).join(', '),
      },
      status: 'pending',
      attempts: 0,
      nextRetryAt: admin.firestore.FieldValue.serverTimestamp(),
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
    });
    logger.info('weekly_digest_enqueued', {
      scoping: scopingIds.length,
      solved: solvedIds.length,
    });
  }
);
