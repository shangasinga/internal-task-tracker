/**
 * Public, read-only status of one request for its requester, found by the
 * random token in their private link. Served at /api/status/<token> through
 * a Hosting rewrite, so the page and the API share one origin.
 */
import { onRequest } from 'firebase-functions/v2/https';
import { logger } from 'firebase-functions';
import { getDb } from './shared/admin';
import { PUBLIC_SOURCE_FIELDS, STATUS_TOKEN_PATTERN, publicStatus } from './shared/publicStatus';

export const requestStatus = onRequest(
  { region: 'us-central1', invoker: 'public', cors: false, maxInstances: 5, memory: '256MiB' },
  async (req, res) => {
    res.set('X-Robots-Tag', 'noindex');
    if (req.method !== 'GET') {
      res.status(405).json({ ok: false });
      return;
    }
    const token = String(req.path.split('/').filter(Boolean).pop() || '');
    if (!STATUS_TOKEN_PATTERN.test(token)) {
      res.status(404).json({ ok: false });
      return;
    }
    try {
      const snap = await getDb()
        .collection('requests')
        .where('statusToken', '==', token)
        .select(...PUBLIC_SOURCE_FIELDS)
        .limit(1)
        .get();
      if (snap.empty) {
        res.status(404).json({ ok: false });
        return;
      }
      res.set('Cache-Control', 'private, max-age=60');
      res.status(200).json({ ok: true, request: publicStatus(snap.docs[0].data()) });
    } catch (err) {
      logger.error('request_status_failed', { message: err instanceof Error ? err.message : String(err) });
      res.status(500).json({ ok: false });
    }
  }
);
