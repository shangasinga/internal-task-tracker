/**
 * Zapier callback HTTPS stub — README §12.5 / Phase 8.
 * Auth via ZAP_CALLBACK_SECRET; inbox deduplication by callbackId.
 * Do not regenerate originating outbox events from callbacks.
 */
import { onRequest } from 'firebase-functions/v2/https';
import { logger } from 'firebase-functions';
import { getDb, admin } from './shared/admin';
import { readCallbackSecret, zapCallbackSecret } from './shared/secrets';

function assertCallbackAuth(req: {
  get: (h: string) => string | undefined;
}): void {
  const expected = readCallbackSecret();
  if (!expected) {
    throw Object.assign(new Error('Callback secret is not configured'), {
      status: 503,
    });
  }
  const provided =
    req.get('x-zap-callback-secret') ||
    req.get('X-Zap-Callback-Secret') ||
    (req.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!provided || provided !== expected) {
    throw Object.assign(new Error('Unauthorized'), { status: 401 });
  }
}

export interface ZapierCallbackBody {
  callbackId: string;
  eventId: string;
  status: string;
  providerReference?: string | null;
  occurredAt?: string | null;
  errorMessage?: string | null;
}

export function parseCallbackBody(raw: unknown): ZapierCallbackBody {
  const body = (typeof raw === 'string' ? JSON.parse(raw) : raw || {}) as Record<
    string,
    unknown
  >;
  const callbackId = String(body.callbackId || '').trim();
  const eventId = String(body.eventId || '').trim();
  if (!callbackId || !eventId) {
    throw Object.assign(new Error('callbackId and eventId are required'), {
      status: 400,
    });
  }
  return {
    callbackId,
    eventId,
    status: String(body.status || 'sent').trim(),
    providerReference:
      body.providerReference != null ? String(body.providerReference) : null,
    occurredAt: body.occurredAt != null ? String(body.occurredAt) : null,
    errorMessage: body.errorMessage != null ? String(body.errorMessage) : null,
  };
}

/**
 * Idempotent callback processing stub.
 * Replay of the same callbackId returns success without side effects.
 */
export async function processZapierCallback(
  body: ZapierCallbackBody
): Promise<{ duplicate: boolean }> {
  const inboxRef = getDb().collection('webhookInbox').doc(body.callbackId);
  const existing = await inboxRef.get();
  if (existing.exists) {
    return { duplicate: true };
  }

  await getDb().runTransaction(async (tx) => {
    const again = await tx.get(inboxRef);
    if (again.exists) return;

    // All reads before writes (Firestore transaction rule).
    const outboxRef = getDb().collection('webhookOutbox').doc(body.eventId);
    const outboxSnap = await tx.get(outboxRef);

    tx.set(inboxRef, {
      callbackId: body.callbackId,
      eventId: body.eventId,
      status: body.status,
      providerReference: body.providerReference,
      errorMessage: body.errorMessage,
      occurredAt: body.occurredAt,
      processedAt: admin.firestore.FieldValue.serverTimestamp(),
      schemaVersion: 1,
    });

    // Update outbox delivery state when present — never recreate outbound events.
    if (outboxSnap.exists) {
      const ok = body.status === 'sent' || body.status === 'accepted';
      tx.update(outboxRef, {
        status: ok ? 'sent' : 'failed',
        lastError: ok ? null : body.errorMessage || 'Callback reported failure',
        sentAt: ok ? admin.firestore.FieldValue.serverTimestamp() : null,
        leaseOwner: null,
        leaseExpiresAt: null,
      });
    }
  });

  return { duplicate: false };
}

export const zapierCallback = onRequest(
  {
    region: 'us-central1',
    invoker: 'public',
    secrets: [zapCallbackSecret],
  },
  async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).send('Method Not Allowed');
      return;
    }
    try {
      assertCallbackAuth(req);
      const body = parseCallbackBody(req.body);
      const result = await processZapierCallback(body);
      logger.info('zapier_callback_ok', {
        callbackId: body.callbackId,
        eventId: body.eventId,
        duplicate: result.duplicate,
      });
      res.status(200).json({ ok: true, duplicate: result.duplicate });
    } catch (err) {
      const status =
        err && typeof err === 'object' && 'status' in err
          ? Number((err as { status: number }).status)
          : 500;
      const message = err instanceof Error ? err.message : 'Callback failed';
      if (status >= 500) {
        logger.error('zapier_callback_error', { message });
      }
      res.status(status).json({ ok: false, error: message });
    }
  }
);
