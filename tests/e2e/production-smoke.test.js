import { describe, expect, it } from 'vitest';

const HOST = process.env.E2E_BASE_URL || 'https://bms-task-mgt.web.app';
const INGEST =
  process.env.E2E_INGEST_URL ||
  'https://us-central1-bms-task-mgt.cloudfunctions.net/ingestFormSubmission';
const HEALTH =
  process.env.E2E_HEALTH_URL ||
  'https://us-central1-bms-task-mgt.cloudfunctions.net/health';

describe('deployed surface', () => {
  it('serves the sign-in app without Zapier or Cloudinary secrets', async () => {
    const response = await fetch(HOST);
    expect(response.status).toBe(200);
    const html = await response.text();
    expect(html.toLowerCase()).toContain('bms tracker');
    const script = html.match(/src="(\/assets\/index-[^"]+\.js)"/);
    expect(script).toBeTruthy();
    const bundle = await fetch(new URL(script[1], HOST));
    expect(bundle.status).toBe(200);
    const source = await bundle.text();
    expect(source).toContain('Continue with Google');
    expect(source).not.toContain('hooks.zapier.com');
    expect(source).not.toContain('CLOUDINARY_API_SECRET');
    expect(source).not.toContain('FORM_INGESTION_SECRET');
    expect(html).not.toContain('hooks.zapier.com');
  });

  it('answers the ingest URL and rejects an unsigned post', async () => {
    const get = await fetch(INGEST);
    expect(get.status).toBe(200);
    const body = await get.json();
    expect(body.ok).toBe(true);
    expect(body.accepts).toBe('POST');

    const post = await fetch(INGEST, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sourceResponseId: 'e2e-unsigned' }),
    });
    expect(post.status).toBe(401);
  });

  it('reports the deployed function environment as production', async () => {
    const response = await fetch(HEALTH);
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.ok).toBe(true);
    expect(body.environment).toBe('production');
  });
});
