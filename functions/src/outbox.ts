/**
 * Firestore-triggered outbox delivery stub (README §11.4 / Phase 8 skeleton).
 * Lease fields prevent concurrent delivery; Zapier URLs resolved server-side only.
 */
import { onDocumentCreated } from 'firebase-functions/v2/firestore';
import { logger } from 'firebase-functions';
import { getDb, admin } from './shared/admin';
import { zapDestinationUrl } from './shared/secrets';

const LEASE_MS = 60_000;
/** Give up on a slow Zapier call well inside the lease, so the retry path takes over. */
export const ZAPIER_TIMEOUT_MS = 15_000;

export interface OutboxLeaseFields {
  status: 'pending' | 'sending' | 'sent' | 'failed' | 'dead';
  attempts: number;
  leaseOwner: string | null;
  leaseExpiresAt: admin.firestore.Timestamp | null;
  lastError: string | null;
  nextRetryAt?: admin.firestore.Timestamp | null;
  sentAt?: admin.firestore.Timestamp | null;
}

/**
 * Attempt to acquire a delivery lease. Returns false if already leased/sent.
 */
export async function tryAcquireOutboxLease(
  eventId: string,
  owner: string,
  now = new Date()
): Promise<boolean> {
  const ref = getDb().collection('webhookOutbox').doc(eventId);
  return getDb().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) return false;
    const data = snap.data() || {};
    const status = String(data.status || 'pending');
    if (status === 'sent' || status === 'dead') return false;
    if (status === 'sending') {
      const expires = data.leaseExpiresAt as admin.firestore.Timestamp | undefined;
      if (expires && expires.toMillis() > now.getTime()) {
        return false;
      }
    }
    tx.update(ref, {
      status: 'sending',
      leaseOwner: owner,
      leaseExpiresAt: admin.firestore.Timestamp.fromMillis(now.getTime() + LEASE_MS),
      attempts: Number(data.attempts || 0) + 1,
    });
    return true;
  });
}

/**
 * Stub delivery: resolves destination URL from env (never from client),
 * marks pending→sending→sent or schedules retry. Full Zapier HTTP in later phase.
 */
export async function deliverOutboxEvent(eventId: string): Promise<void> {
  const owner = `cf-outbox-${process.env.K_REVISION || 'local'}-${Date.now()}`;
  const acquired = await tryAcquireOutboxLease(eventId, owner);
  if (!acquired) {
    logger.info('outbox_lease_skipped', { eventId });
    return;
  }

  const ref = getDb().collection('webhookOutbox').doc(eventId);
  const snap = await ref.get();
  const data = snap.data() || {};
  const destination = String(data.destination || 'confirmation');
  const known = [
    'confirmation',
    'assignment',
    'sla',
    'follow_up',
    'digest',
    'requester_status',
  ] as const;
  type Dest = (typeof known)[number];
  const dest: Dest = (known as readonly string[]).includes(destination)
    ? (destination as Dest)
    : 'confirmation';
  const url = zapDestinationUrl(dest);
  const attempts = Number(data.attempts || 0);
  const maxAttempts = Number(data.maxAttempts || 5);

  if (!url) {
    logger.warn('outbox_destination_unconfigured', { eventId, destination });
    await ref.update({
      status: attempts >= maxAttempts ? 'dead' : 'failed',
      leaseOwner: null,
      leaseExpiresAt: null,
      lastError: `Destination URL not configured for ${destination}`,
      nextRetryAt: admin.firestore.Timestamp.fromMillis(Date.now() + 5 * 60_000),
    });
    return;
  }

  try {
    const body = data.payload || {
      eventId,
      destination,
      requestId: data.requestId || null,
      ticketNumber: data.ticketNumber || null,
    };
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(ZAPIER_TIMEOUT_MS),
    });
    if (!res.ok) {
      throw new Error(`Zapier HTTP ${res.status}`);
    }
    await ref.update({
      status: 'sent',
      sentAt: admin.firestore.FieldValue.serverTimestamp(),
      leaseOwner: null,
      leaseExpiresAt: null,
      lastError: null,
    });
    logger.info('outbox_delivered', { eventId, destination });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const dead = attempts >= maxAttempts;
    const backoffMs = Math.min(3600_000, 30_000 * 2 ** Math.min(attempts, 6));
    await ref.update({
      status: dead ? 'dead' : 'failed',
      leaseOwner: null,
      leaseExpiresAt: null,
      lastError: message,
      nextRetryAt: admin.firestore.Timestamp.fromMillis(Date.now() + backoffMs),
    });
    logger.warn('outbox_delivery_failed', { eventId, destination, message, dead });
  }
}

/** Trigger on new webhookOutbox documents. Scale-to-zero (no minInstances). */
export const onOutboxCreated = onDocumentCreated(
  {
    document: 'webhookOutbox/{eventId}',
    region: 'us-central1',
  },
  async (event) => {
    const eventId = event.params.eventId;
    if (!eventId) return;
    try {
      await deliverOutboxEvent(eventId);
    } catch (err) {
      logger.error('outbox_delivery_error', {
        eventId,
        message: err instanceof Error ? err.message : String(err),
      });
    }
  }
);
