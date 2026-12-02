/**
 * Keeps the list and search fields on each request in step with its data,
 * and gives every request a private status-link token.
 * The write this makes re-triggers the function once and then stops,
 * because the recomputed fields match.
 */
import { onDocumentWritten } from 'firebase-functions/v2/firestore';
import { logger } from 'firebase-functions';
import { getDb } from './shared/admin';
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

/** Writes the fields on every request that is missing or out of date. */
export async function backfillRequestIndex(): Promise<number> {
  const snap = await getDb().collection('requests').get();
  let batch = getDb().batch();
  let pending = 0;
  let updated = 0;
  for (const docSnap of snap.docs) {
    const patch = requestIndexPatch(docSnap.data() || {});
    if (!patch) continue;
    batch.update(docSnap.ref, patch as FirebaseFirestore.UpdateData<FirebaseFirestore.DocumentData>);
    pending += 1;
    updated += 1;
    if (pending === 400) {
      await batch.commit();
      batch = getDb().batch();
      pending = 0;
    }
  }
  if (pending) await batch.commit();
  logger.info('request_index_backfilled', { scanned: snap.size, updated });
  return updated;
}
