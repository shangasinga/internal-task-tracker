/**
 * Cloud Functions entry — trusted backend (README §5, §11).
 * Scale-to-zero: do not set minInstances.
 */
import { setGlobalOptions } from 'firebase-functions/v2';
import { onRequest } from 'firebase-functions/v2/https';
import { logger } from 'firebase-functions';
import {
  assertIngestSecret,
  formIngestionSecret,
  parseIngestBody,
  processFormIngestion,
} from './ingestion';
import { getAdmin } from './shared/admin';
import { appEnvironment } from './shared/environment';

// Ensure Admin SDK is initialized once per instance.
getAdmin();

setGlobalOptions({
  region: 'us-central1',
  maxInstances: 20,
  // Do not set minInstances — must remain scale-to-zero for cost control.
});

/** Health check used by CI and ops. Does not expose secrets. */
export const health = onRequest({ invoker: 'public' }, (req, res) => {
  if (req.method !== 'GET') {
    res.status(405).send('Method Not Allowed');
    return;
  }
  logger.info('health_ok');
  res.status(200).json({
    ok: true,
    service: 'automation-request-tracker',
    environment: appEnvironment(),
    phase: 8,
  });
});

/**
 * Apps Script → Cloud Functions form ingestion (Phase 4).
 * Secret header required; creates requests only here (not from browser).
 */
export const ingestFormSubmission = onRequest(
  {
    region: 'us-central1',
    secrets: [formIngestionSecret],
    invoker: 'public',
    cors: false,
  },
  async (req, res) => {
    if (req.method === 'GET') {
      res.status(200).json({
        ok: true,
        service: 'ingestFormSubmission',
        accepts: 'POST',
        auth: 'X-Ingest-Secret',
      });
      return;
    }
    if (req.method !== 'POST') {
      res.status(405).send('Method Not Allowed');
      return;
    }
    try {
      assertIngestSecret(req);
      const payload = parseIngestBody(req.body, req.get('content-length') || undefined);
      const result = await processFormIngestion(payload);
      logger.info('ingest_ok', {
        sourceResponseId: payload.sourceResponseId,
        created: result.created,
        needsReview: result.needsReview,
        ticketNumber: result.ticketNumber,
      });
      res.status(result.created ? 201 : 200).json({
        ok: true,
        ...result,
      });
    } catch (err) {
      const status =
        err && typeof err === 'object' && 'status' in err
          ? Number((err as { status: number }).status)
          : 500;
      const message = err instanceof Error ? err.message : 'Ingestion failed';
      if (status >= 500) {
        logger.error('ingest_error', { message });
      } else {
        logger.warn('ingest_rejected', { status, message });
      }
      res.status(status || 500).json({ ok: false, error: message });
    }
  }
);

export { onOutboxCreated } from './outbox';
export { retryOutboxEvents, retryOutboxSchedule } from './scheduler';
export { zapierCallback } from './callbacks';
export {
  processSlaReminders,
  processDeferralReviews,
  processWeeklyDigest,
} from './slaJobs';
export { cloudinarySign, cloudinaryDelete } from './cloudinary';
export { onRequestMetrics, recomputeDashboardMetrics, recomputeMetricsNow } from './dashboardMetrics';
export { onRequestIndex } from './requestIndex';
export { requestStatus } from './requestStatus';
