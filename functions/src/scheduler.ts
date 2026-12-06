/**
 * Cloud Scheduler retry stub — README §11.4 / Phase 8.
 * Processes eligible pending outbox events in batches of 25 every ~5 minutes.
 */
import { onRequest } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { logger } from 'firebase-functions';
import { getDb, admin } from './shared/admin';
import { deliverOutboxEvent } from './outbox';

export const OUTBOX_RETRY_BATCH_SIZE = 25;

/**
 * Outbox items due for delivery (bounded batch): pending/failed items whose
 * retry time has come, plus items stuck in `sending` because the function
 * that held the lease crashed or timed out before releasing it.
 */
export async function listOutboxRetryBatch(
  limit = OUTBOX_RETRY_BATCH_SIZE,
  now = new Date()
): Promise<string[]> {
  const at = admin.firestore.Timestamp.fromDate(now);
  const outbox = getDb().collection('webhookOutbox');
  const [due, stuck] = await Promise.all([
    outbox
      .where('status', 'in', ['pending', 'failed'])
      .where('nextRetryAt', '<=', at)
      .orderBy('nextRetryAt', 'asc')
      .limit(limit)
      .get(),
    outbox
      .where('status', '==', 'sending')
      .where('leaseExpiresAt', '<=', at)
      .orderBy('leaseExpiresAt', 'asc')
      .limit(limit)
      .get(),
  ]);
  const ids = [...stuck.docs, ...due.docs].map((d) => d.id);
  return [...new Set(ids)].slice(0, limit);
}

async function runOutboxRetryBatch(): Promise<number> {
  const ids = await listOutboxRetryBatch(OUTBOX_RETRY_BATCH_SIZE);
  for (const id of ids) {
    await deliverOutboxEvent(id);
  }
  logger.info('outbox_retry_batch', { processed: ids.length, batchSize: OUTBOX_RETRY_BATCH_SIZE });
  return ids.length;
}

/** Every five minutes. Scale-to-zero; Cloud Scheduler invokes the function. */
export const retryOutboxSchedule = onSchedule(
  {
    schedule: 'every 5 minutes',
    region: 'us-central1',
    timeoutSeconds: 120,
  },
  async () => {
    await runOutboxRetryBatch();
  }
);

/** Secured HTTPS endpoint for a manual retry. */
export const retryOutboxEvents = onRequest(
  {
    region: 'us-central1',
    invoker: 'private',
  },
  async (req, res) => {
    if (req.method !== 'POST' && req.method !== 'GET') {
      res.status(405).send('Method Not Allowed');
      return;
    }

    try {
      const processed = await runOutboxRetryBatch();
      res.status(200).json({
        ok: true,
        processed,
        batchSize: OUTBOX_RETRY_BATCH_SIZE,
      });
    } catch (err) {
      logger.error('outbox_retry_error', {
        message: err instanceof Error ? err.message : String(err),
      });
      res.status(500).json({ ok: false, error: 'Retry batch failed' });
    }
  }
);
