/**
 * Cloudinary signed upload and delete (README §13 / Phase 10).
 * The API secret stays in Cloud Functions. Callers present a Firebase ID token.
 */
import { onRequest } from 'firebase-functions/v2/https';
import { createHash } from 'node:crypto';
import { logger } from 'firebase-functions';
import type { Request } from 'firebase-functions/v2/https';
import { getAuth, getDb } from './shared/admin';
import { APP_ORIGINS } from './shared/cors';
import { cloudinaryApiSecret, readSecret } from './shared/secrets';

const MAX_BYTES = 5 * 1024 * 1024;

const ALLOWED_EXT = new Set([
  'pdf',
  'txt',
  'csv',
  'docx',
  'xlsx',
  'png',
  'jpg',
  'jpeg',
  'webp',
]);

const ALLOWED_MIME = new Set([
  'application/pdf',
  'text/plain',
  'text/csv',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'image/png',
  'image/jpeg',
  'image/webp',
]);

function signParams(params: Record<string, string | number>, apiSecret: string): string {
  const toSign = Object.keys(params)
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join('&');
  return createHash('sha1')
    .update(toSign + apiSecret)
    .digest('hex');
}

function cloudinaryConfig(): { apiSecret: string; cloudName: string; apiKey: string; folder: string } {
  return {
    apiSecret: readSecret(cloudinaryApiSecret, 'CLOUDINARY_API_SECRET'),
    cloudName: process.env.CLOUDINARY_CLOUD_NAME || '',
    apiKey: process.env.CLOUDINARY_API_KEY || '',
    folder: process.env.CLOUDINARY_UPLOAD_FOLDER || 'automation-requests',
  };
}

function bearerToken(req: Request): string {
  return (req.get('authorization') || '').replace(/^Bearer\s+/i, '').trim();
}

async function assertActiveMember(req: Request): Promise<{ email: string; uid: string }> {
  const token = bearerToken(req);
  if (!token) {
    throw Object.assign(new Error('Missing ID token'), { status: 401 });
  }
  const decoded = await getAuth().verifyIdToken(token);
  const email = String(decoded.email || '').trim().toLowerCase();
  if (!email) {
    throw Object.assign(new Error('Unauthorized'), { status: 401 });
  }
  const snap = await getDb().collection('users').doc(email).get();
  const data = snap.data() || {};
  const role = String(data.role || '').toLowerCase();
  const status = String(data.status || '');
  const active = snap.exists && data.isActive !== false && status !== 'disabled';
  const allowed = role === 'admin' || role === 'administrator' || role === 'member';
  if (!active || !allowed) {
    throw Object.assign(new Error('Forbidden'), { status: 403 });
  }
  return { email, uid: decoded.uid };
}

function assertUploadMetadata(body: Record<string, unknown>): { filename: string; bytes: number } {
  const filename = String(body.filename || body.fileName || '').trim();
  const ext = filename.includes('.') ? filename.split('.').pop()!.toLowerCase() : '';
  const mime = String(body.mimeType || body.contentType || '').trim().toLowerCase();
  const bytes = Number(body.bytes ?? body.size ?? 0);

  if (!filename || !ALLOWED_EXT.has(ext)) {
    throw Object.assign(new Error('File type is not allowed'), { status: 400 });
  }
  if (mime && !ALLOWED_MIME.has(mime)) {
    throw Object.assign(new Error('MIME type is not allowed'), { status: 400 });
  }
  if (!Number.isFinite(bytes) || bytes <= 0 || bytes > MAX_BYTES) {
    throw Object.assign(new Error('File must be between 1 byte and 5 MB'), { status: 400 });
  }
  return { filename, bytes };
}

function httpStatus(err: unknown): number {
  if (err && typeof err === 'object' && 'status' in err) {
    return Number((err as { status: number }).status) || 500;
  }
  return 500;
}

export const cloudinarySign = onRequest(
  {
    region: 'us-central1',
    invoker: 'public',
    cors: APP_ORIGINS,
    timeoutSeconds: 30,
    secrets: [cloudinaryApiSecret],
  },
  async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).send('Method Not Allowed');
      return;
    }

    try {
      await assertActiveMember(req);
      const cfg = cloudinaryConfig();
      if (!cfg.apiSecret || !cfg.cloudName || !cfg.apiKey) {
        res.status(503).json({ ok: false, error: 'Cloudinary is not configured' });
        return;
      }
      const body = (req.body || {}) as Record<string, unknown>;
      assertUploadMetadata(body);

      const timestamp = Math.floor(Date.now() / 1000);
      const params = { folder: cfg.folder, timestamp };
      const signature = signParams(params, cfg.apiSecret);

      res.status(200).json({
        ok: true,
        cloudName: cfg.cloudName,
        apiKey: cfg.apiKey,
        timestamp,
        folder: cfg.folder,
        signature,
      });
    } catch (err) {
      const status = httpStatus(err);
      logger.warn('cloudinary_sign_rejected', {
        message: err instanceof Error ? err.message : String(err),
      });
      res.status(status).json({
        ok: false,
        error: status === 400 ? (err instanceof Error ? err.message : 'Invalid file') : 'Unauthorized',
      });
    }
  }
);

export const cloudinaryDelete = onRequest(
  {
    region: 'us-central1',
    invoker: 'public',
    cors: APP_ORIGINS,
    timeoutSeconds: 30,
    secrets: [cloudinaryApiSecret],
  },
  async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).send('Method Not Allowed');
      return;
    }

    try {
      await assertActiveMember(req);
      const cfg = cloudinaryConfig();
      if (!cfg.apiSecret || !cfg.cloudName || !cfg.apiKey) {
        res.status(503).json({ ok: false, error: 'Cloudinary is not configured' });
        return;
      }

      const body = (req.body || {}) as Record<string, unknown>;
      const publicId = String(body.publicId || body.public_id || '').trim();
      const resourceType = String(body.resourceType || body.resource_type || 'raw');
      if (!publicId || publicId.includes('..') || !publicId.startsWith(cfg.folder)) {
        res.status(400).json({ ok: false, error: 'publicId must stay inside the upload folder' });
        return;
      }
      if (!['image', 'raw', 'video'].includes(resourceType)) {
        res.status(400).json({ ok: false, error: 'Unsupported resource type' });
        return;
      }

      const timestamp = Math.floor(Date.now() / 1000);
      const params = { public_id: publicId, timestamp };
      const signature = signParams(params, cfg.apiSecret);
      const form = new URLSearchParams({
        public_id: publicId,
        timestamp: String(timestamp),
        api_key: cfg.apiKey,
        signature,
      });
      const destroyUrl = `https://api.cloudinary.com/v1_1/${cfg.cloudName}/${resourceType}/destroy`;
      const response = await fetch(destroyUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: form.toString(),
      });
      const result = (await response.json().catch(() => ({}))) as { result?: string };
      if (!response.ok || (result.result && result.result !== 'ok' && result.result !== 'not found')) {
        logger.warn('cloudinary_delete_failed', { status: response.status, result: result.result });
        res.status(502).json({ ok: false, error: 'Cloudinary did not delete the file' });
        return;
      }

      res.status(200).json({ ok: true, result: result.result || 'ok' });
    } catch (err) {
      const status = httpStatus(err);
      logger.warn('cloudinary_delete_rejected', {
        message: err instanceof Error ? err.message : String(err),
      });
      res.status(status).json({ ok: false, error: 'Unauthorized' });
    }
  }
);
