/**
 * SLA reminders, deferral reviews, weekly digest (README Phase 11).
 * Queries the normalised statusKey, so legacy status spellings are included.
 * Paused and finished requests never get due reminders: only scoping and wip are read.
 */
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { logger } from 'firebase-functions';
import { getDb, admin } from './shared/admin';
import { reminderPayload } from './shared/reminderPayload';

const PAGE = 100;
const MAX_SCAN = 2000;
const DUE_SOON_MS = 24 * 60 * 60 * 1000;
/** Overdue reminders still go out after a missed run or a short outage, up to a day late. */
const OVERDUE_LOOKBACK_MS = 24 * 60 * 60 * 1000;
const OPEN_STATUS_KEYS = ['scoping', 'wip'];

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

/** Reminder due for a request at `now`, or '' when none. Overdue only within the look-back window. */
export function reminderKind(dueMs: number, now: number): '' | 'due' | 'due_soon' {
  if (!Number.isFinite(dueMs) || dueMs <= 0) return '';
  if (dueMs <= now) return now - dueMs <= OVERDUE_LOOKBACK_MS ? 'due' : '';
  return dueMs - now <= DUE_SOON_MS ? 'due_soon' : '';
}

/**
 * Every 15 minutes — due-soon and due reminders (once each via dedupe keys).
 * Reads only open requests whose SLA falls inside [now - look-back, now + 24 h],
 * so a request is read for about two days around its due date, not forever.
 */
export const processSlaReminders = onSchedule(
  {
    schedule: 'every 15 minutes',
    region: 'us-central1',
    timeoutSeconds: 120,
    memory: '256MiB',
  },
  async () => {
    const now = Date.now();
    const base = getDb()
      .collection('requests')
      .where('statusKey', 'in', OPEN_STATUS_KEYS)
      .where('slaDueAt', '>=', admin.firestore.Timestamp.fromMillis(now - OVERDUE_LOOKBACK_MS))
      .where('slaDueAt', '<=', admin.firestore.Timestamp.fromMillis(now + DUE_SOON_MS))
      .orderBy('slaDueAt');
    let created = 0;
    let scanned = 0;
    let last: admin.firestore.QueryDocumentSnapshot | undefined;
    while (scanned < MAX_SCAN) {
      const snap = await (last ? base.startAfter(last) : base).limit(PAGE).get();
      for (const doc of snap.docs) {
        scanned += 1;
        const data = doc.data();
        const due = data.slaDueAt as admin.firestore.Timestamp | undefined;
        const dueMs = due && typeof due.toMillis === 'function' ? due.toMillis() : 0;
        const reminder = reminderKind(dueMs, now);
        if (!reminder) continue;
        const ok = await enqueueReminder({
          requestId: doc.id,
          ticketNumber: String(data.ticketNumber || doc.id),
          kind: `sla.${reminder}`,
          dedupeKey: `${doc.id}:sla:${reminder}:${dueMs}`,
          payload: reminderPayload(doc.id, data, reminder, `sla.${reminder}`),
        });
        if (ok) created += 1;
      }
      if (snap.size < PAGE) break;
      last = snap.docs[snap.size - 1];
    }
    if (scanned >= MAX_SCAN) logger.warn('sla_scan_capped', { scanned });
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
      getDb().collection('requests').where('statusKey', '==', 'deferred'),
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
      getDb().collection('requests').where('statusKey', '==', 'scoping'),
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
      .filter((d) => d.data().statusKey === 'solved')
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
