/**
 * Keeps the list and search fields on each request in step with its data,
 * and gives every request a private status-link token.
 * The write this makes re-triggers the function once and then stops,
 * because the recomputed fields match.
 */
import { onDocumentWritten } from 'firebase-functions/v2/firestore';
import { logger } from 'firebase-functions';
import { requestIndexPatch } from './shared/requestPatch';

export const onRequestIndex = onDocumentWritten(
  { document: 'requests/{requestId}', region: 'us-central1' },
  async (event) => {
    const after = event.data?.after;
    if (!after?.exists) return;
    const patch = requestIndexPatch(after.data() || {});
    if (!patch) return;
    await after.ref.update(patch);
    logger.info('request_index_updated', { requestId: event.params.requestId });
  }
);
