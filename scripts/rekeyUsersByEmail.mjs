/**
 * Copy every users document onto users/{lowercase-email}.
 * Documents already stored at that id are left in place.
 * A non-email id is removed only after the email document exists.
 */
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { dirname, join } from 'node:path';

const PROJECT_ID = 'bms-task-mgt';
const BASE = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents`;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function accessToken() {
  const firebaseBin = realpathSync(
    execFileSync('which', ['firebase'], { encoding: 'utf8' }).trim()
  );
  const toolsRoot = dirname(dirname(dirname(firebaseBin)));
  const toolsRequire = createRequire(join(toolsRoot, 'package.json'));
  const auth = toolsRequire('./lib/auth');
  const account = auth.getGlobalDefaultAccount();
  if (!account?.tokens?.refresh_token) {
    throw new Error('Firebase CLI is not logged in. Run firebase login, then retry.');
  }
  const tokens = await Promise.race([
    auth.getAccessToken(account.tokens.refresh_token, []),
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error('Firebase CLI token refresh timed out')), 20000)
    ),
  ]);
  if (!tokens?.access_token) throw new Error('Could not refresh the Firebase CLI access token.');
  return tokens.access_token;
}

async function api(token, method, url, body) {
  const response = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body,
    signal: AbortSignal.timeout(20000),
  });
  const text = await response.text();
  let json = null;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      json = { raw: text };
    }
  }
  if (response.status === 404 && method === 'GET') return null;
  if (response.status >= 300) {
    const message = json?.error?.message || text;
    throw new Error(`${method} ${url} failed: HTTP ${response.status} ${message}`);
  }
  return json;
}

function idFromName(name) {
  return decodeURIComponent(name.split('/').pop());
}

function stringField(fields, key) {
  const value = fields?.[key];
  if (!value || value.stringValue == null) return '';
  return String(value.stringValue).trim();
}

function emailFor(id, fields) {
  const candidates = [
    stringField(fields, 'email'),
    stringField(fields, 'Email'),
    stringField(fields, 'userEmail'),
    stringField(fields, 'mail'),
    id,
  ];
  for (const candidate of candidates) {
    const email = candidate.toLowerCase();
    if (EMAIL.test(email)) return email;
  }
  return '';
}

function userUrl(email) {
  return `${BASE}/users/${encodeURIComponent(email)}`;
}

async function listDocuments(token) {
  const docs = [];
  let pageToken = '';
  do {
    const url = new URL(`${BASE}/users`);
    url.searchParams.set('pageSize', '100');
    if (pageToken) url.searchParams.set('pageToken', pageToken);
    const page = await api(token, 'GET', url);
    docs.push(...(page.documents || []));
    pageToken = page.nextPageToken || '';
  } while (pageToken);
  return docs;
}

async function listCollectionIds(token, documentName) {
  const json = await api(
    token,
    'POST',
    `https://firestore.googleapis.com/v1/${documentName}:listCollectionIds`,
    '{}'
  );
  return json.collectionIds || [];
}

const token = await accessToken();
const docs = await listDocuments(token);
const kept = [];
const created = [];
const skipped = [];

for (const doc of docs) {
  const id = idFromName(doc.name);
  const email = emailFor(id, doc.fields);
  if (!email) {
    skipped.push(id);
    continue;
  }

  const target = await api(token, 'GET', userUrl(email));
  if (id.toLowerCase() === email) {
    if (stringField(doc.fields, 'email') !== email) {
      await api(token, 'PATCH', `${userUrl(email)}?updateMask.fieldPaths=email`, JSON.stringify({
        fields: { email: { stringValue: email } },
      }));
    }
    kept.push(email);
    continue;
  }

  if (!target) {
    const fields = {
      ...(doc.fields || {}),
      email: { stringValue: email },
      legacyDocumentId: { stringValue: id },
    };
    await api(token, 'PATCH', userUrl(email), JSON.stringify({ fields }));
    created.push(`${id} -> ${email}`);
  } else {
    kept.push(email);
  }

  const children = await listCollectionIds(token, doc.name);
  if (children.length > 0) {
    skipped.push(`${id} (kept; has ${children.join(', ')})`);
    continue;
  }
  await api(token, 'DELETE', `https://firestore.googleapis.com/v1/${doc.name}`);
}

console.log(`Email-keyed users: ${new Set(kept).size} already in place.`);
kept.forEach((email) => console.log(`  kept users/${email}`));
console.log(`Created ${created.length} users/{email} document(s).`);
created.forEach((line) => console.log(`  created ${line}`));
console.log(`Skipped ${skipped.length} document(s) with no email.`);
skipped.forEach((id) => console.log(`  skipped ${id}`));
