/**
 * Delete requests whose document id is not REQ-YYYY-######.
 * Subcollections are removed first. Matching request ids are left in place.
 */
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { dirname, join } from 'node:path';

const PROJECT_ID = 'bms-task-mgt';
const REQUEST_ID = /^REQ-\d{4}-\d{6}$/;
const BASE = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents`;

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
  if (response.status >= 300) {
    const message = json?.error?.message || text;
    throw new Error(`${method} ${url} failed: HTTP ${response.status} ${message}`);
  }
  return json;
}

function idFromName(name) {
  return decodeURIComponent(name.split('/').pop());
}

async function listDocuments(token, collectionUrl) {
  const docs = [];
  let pageToken = '';
  do {
    const url = new URL(collectionUrl);
    url.searchParams.set('pageSize', '100');
    if (pageToken) url.searchParams.set('pageToken', pageToken);
    const page = await api(token, 'GET', url);
    docs.push(...(page.documents || []));
    pageToken = page.nextPageToken || '';
  } while (pageToken);
  return docs;
}

async function listCollectionIds(token, documentName) {
  const url = `https://firestore.googleapis.com/v1/${documentName}:listCollectionIds`;
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: '{}',
    signal: AbortSignal.timeout(20000),
  });
  const json = await response.json().catch(() => ({}));
  if (response.status >= 300) {
    throw new Error(`listCollectionIds failed: HTTP ${response.status} ${json?.error?.message || ''}`);
  }
  return json.collectionIds || [];
}

async function deleteDocument(token, documentName) {
  const collectionIds = await listCollectionIds(token, documentName);
  for (const collectionId of collectionIds) {
    const children = await listDocuments(
      token,
      `https://firestore.googleapis.com/v1/${documentName}/${collectionId}`
    );
    for (const child of children) {
      await deleteDocument(token, child.name);
    }
  }
  await api(token, 'DELETE', `https://firestore.googleapis.com/v1/${documentName}`);
}

console.log('Listing requests…');
const token = await accessToken();
const requests = await listDocuments(token, `${BASE}/requests`);
console.log(`Found ${requests.length} request document(s).`);
const kept = [];
const removed = [];

for (const doc of requests) {
  const id = idFromName(doc.name);
  if (REQUEST_ID.test(id)) {
    kept.push(id);
    continue;
  }
  await deleteDocument(token, doc.name);
  removed.push(id);
}

console.log(`Kept ${kept.length} request(s) matching REQ-YYYY-######.`);
kept.forEach((id) => console.log(`  kept ${id}`));
console.log(`Deleted ${removed.length} request(s) outside that format.`);
removed.forEach((id) => console.log(`  deleted ${id}`));
