/**
 * SLA reminders, deferral reviews, weekly digest (README Phase 11).
 * Bounded batches; paused statuses skip ordinary due reminders.
 */
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { logger } from 'firebase-functions';
import { getDb, admin } from './shared/admin';

const BATCH = 50;
const DUE_SOON_MS = 24 * 60 * 60 * 1000;

function isPaused(status: string): boolean {
  return status === 'on_hold' || status === 'deferred';
}

function isStopped(status: string): boolean {
  return status === 'solved' || status === 'closed';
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
    const snap = await getDb()
      .collection('requests')
      .where('status', 'in', ['scoping', 'wip'])
      .limit(BATCH)
      .get();

    let created = 0;
    for (const doc of snap.docs) {
      const data = doc.data();
      const status = String(data.status || '');
      if (isPaused(status) || isStopped(status)) continue;
      const due = data.slaDueAt as admin.firestore.Timestamp | undefined;
      if (!due) continue;
      const dueMs = due.toMillis();
      const ticketNumber = String(data.ticketNumber || doc.id);

      if (dueMs <= now) {
        const ok = await enqueueReminder({
          requestId: doc.id,
          ticketNumber,
          kind: 'sla.due',
          dedupeKey: `${doc.id}:sla:due`,
          payload: { ticketNumber, reminder: 'due' },
        });
        if (ok) created += 1;
      } else if (dueMs - now <= DUE_SOON_MS) {
        const ok = await enqueueReminder({
          requestId: doc.id,
          ticketNumber,
          kind: 'sla.due_soon',
          dedupeKey: `${doc.id}:sla:due_soon`,
          payload: { ticketNumber, reminder: 'due_soon' },
        });
        if (ok) created += 1;
      }
    }
    logger.info('sla_reminders', { scanned: snap.size, created });
  }
);

/** Daily deferral review reminders */
export const processDeferralReviews = onSchedule(
  {
    schedule: 'every day 08:00',
    timeZone: 'Africa/Nairobi',
    region: 'us-central1',
    timeoutSeconds: 120,
  },
  async () => {
    const start = new Date();
    start.setUTCHours(0, 0, 0, 0);
    const end = new Date(start);
    end.setUTCDate(end.getUTCDate() + 1);

    const snap = await getDb()
      .collection('requests')
      .where('status', '==', 'deferred')
      .limit(BATCH)
      .get();

    let created = 0;
    for (const doc of snap.docs) {
      const data = doc.data();
      const review = data.deferralReviewDate;
      if (!review) continue;
      const reviewMs =
        typeof review?.toMillis === 'function'
          ? review.toMillis()
          : new Date(review).getTime();
      if (reviewMs < start.getTime() || reviewMs >= end.getTime()) continue;
      const ticketNumber = String(data.ticketNumber || doc.id);
      const ok = await enqueueReminder({
        requestId: doc.id,
        ticketNumber,
        kind: 'sla.deferral_review',
        dedupeKey: `${doc.id}:deferral:${start.toISOString().slice(0, 10)}`,
        payload: { ticketNumber, reminder: 'deferral_review' },
      });
      if (ok) created += 1;
    }
    logger.info('deferral_reviews', { scanned: snap.size, created });
  }
);

/** Weekly digest — Scoping snapshot + Solved in period */
export const processWeeklyDigest = onSchedule(
  {
    schedule: 'every monday 09:00',
    timeZone: 'Africa/Nairobi',
    region: 'us-central1',
    timeoutSeconds: 180,
  },
  async () => {
    const scoping = await getDb()
      .collection('requests')
      .where('status', '==', 'scoping')
      .limit(BATCH)
      .get();

    const weekAgo = admin.firestore.Timestamp.fromMillis(
      Date.now() - 7 * 24 * 60 * 60 * 1000
    );
    let solvedIds: string[] = [];
    try {
      const solved = await getDb()
        .collection('requests')
        .where('status', '==', 'solved')
        .where('solvedAt', '>=', weekAgo)
        .limit(BATCH)
        .get();
      solvedIds = solved.docs.map((d) => d.id);
    } catch {
      solvedIds = [];
    }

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
        scopingCount: scoping.size,
        scopingIds: scoping.docs.map((d) => d.id).slice(0, 50),
        solvedIds,
      },
      status: 'pending',
      attempts: 0,
      nextRetryAt: admin.firestore.FieldValue.serverTimestamp(),
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
    });
    logger.info('weekly_digest_enqueued', {
      scoping: scoping.size,
      solved: solvedIds.length,
    });
  }
);
