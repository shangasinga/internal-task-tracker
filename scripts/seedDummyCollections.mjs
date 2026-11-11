/**
 * Create the Firestore collections this app reads and writes, with dummy documents.
 * Every seeded document has dummySeed: true and dummySeedBatch set.
 *
 *   node scripts/seedDummyCollections.mjs
 *   node scripts/seedDummyCollections.mjs --delete
 *
 * Uses the Firebase CLI login already on this machine. Does not print tokens.
 */
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { dirname, join } from 'node:path';

const PROJECT_ID = 'bms-task-mgt';
const BATCH = 'dummy-seed-2026-11-03';
const BASE = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents`;
const deleteMode = process.argv.includes('--delete');

function marker(extra = {}) {
  return { dummySeed: true, dummySeedBatch: BATCH, ...extra };
}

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
  const tokens = await auth.getAccessToken(account.tokens.refresh_token, []);
  if (!tokens?.access_token) {
    throw new Error('Could not refresh the Firebase CLI access token.');
  }
  return tokens.access_token;
}

function fieldValue(value) {
  if (value === null || value === undefined) return { nullValue: null };
  if (typeof value === 'string') return { stringValue: value };
  if (typeof value === 'boolean') return { booleanValue: value };
  if (typeof value === 'number') {
    return Number.isInteger(value)
      ? { integerValue: String(value) }
      : { doubleValue: value };
  }
  if (value instanceof Date) return { timestampValue: value.toISOString() };
  if (Array.isArray(value)) {
    return { arrayValue: { values: value.map(fieldValue) } };
  }
  if (typeof value === 'object') {
    return { mapValue: { fields: encodeFields(value) } };
  }
  throw new Error(`Unsupported value type: ${typeof value}`);
}

function encodeFields(data) {
  const fields = {};
  for (const [key, value] of Object.entries(data)) {
    fields[key] = fieldValue(value);
  }
  return fields;
}

function docUrl(path) {
  const encoded = path
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
  return `${BASE}/${encoded}`;
}

async function request(token, method, path, body, query) {
  const url = new URL(docUrl(path));
  if (query) {
    for (const [key, value] of Object.entries(query)) url.searchParams.set(key, value);
  }
  const response = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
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
  return { status: response.status, json };
}

function documents() {
  const now = new Date();
  const submittedAt = new Date('2026-11-01T09:00:00.000Z');
  const dueAt = new Date('2026-11-15T09:00:00.000Z');
  const requestId = 'SEED-REQ-2026-000001';

  return [
    ['users/seed.admin@example.com', marker({
      email: 'seed.admin@example.com',
      displayName: 'Seed Administrator',
      role: 'admin',
      status: 'active',
      isActive: true,
      timezone: 'Africa/Lagos',
      invitedBy: 'seed',
      schemaVersion: 1,
      createdAt: now,
      updatedAt: now,
    })],
    ['users/seed.member@example.com', marker({
      email: 'seed.member@example.com',
      displayName: 'Seed Member',
      role: 'member',
      status: 'active',
      isActive: true,
      timezone: 'Africa/Nairobi',
      invitedBy: 'seed.admin@example.com',
      schemaVersion: 1,
      createdAt: now,
      updatedAt: now,
    })],
    ['users/seed.viewer@example.com', marker({
      email: 'seed.viewer@example.com',
      displayName: 'Seed Viewer',
      role: 'viewer',
      status: 'active',
      isActive: true,
      invitedBy: 'seed.admin@example.com',
      schemaVersion: 1,
      createdAt: now,
      updatedAt: now,
    })],
    ['preEnrolledUsers/seed.invite@example.com', marker({
      email: 'seed.invite@example.com',
      displayName: 'Seed Invite',
      role: 'member',
      status: 'invited',
      invitedBy: 'seed.admin@example.com',
      createdAt: now,
    })],
    ['intakeSubmissions/SEED-RESPONSE-001', marker({
      source: 'google_form',
      externalResponseId: 'SEED-RESPONSE-001',
      rawPayload: {
        description: 'Dummy intake. Safe to delete.',
        requesterEmail: 'requester.seed@example.com',
      },
      processingStatus: 'processed',
      requestId,
      ticketNumber: requestId,
      needsReview: false,
      schemaVersion: 1,
      receivedAt: now,
      processedAt: now,
    })],
    [`requests/${requestId}`, marker({
      schemaVersion: 1,
      ticketNumber: requestId,
      row_id: requestId,
      sourceResponseId: 'SEED-RESPONSE-001',
      requestType: 'Workflow improvement',
      systems: ['Example System'],
      description: 'Dummy request created so the requests collection exists. Delete this document when finished.',
      department: 'Operations',
      countries: ['Nigeria'],
      requesterEmail: 'requester.seed@example.com',
      submittedPriority: 'medium',
      submittedAssignee: 'seed.member@example.com',
      priority: 'medium',
      status: 'scoping',
      request_status: 'scoping',
      timeRequirementDays: 14,
      classification: 'very_short',
      needsReview: false,
      submittedAt,
      slaDueAt: dueAt,
      slaState: 'on_track',
      totalPausedMilliseconds: 0,
      assignment: {
        userEmail: 'seed.member@example.com',
        displayName: 'Seed Member',
        assignedBy: 'seed',
        source: 'manual',
        reason: 'Dummy seed',
        manualAssignmentLock: true,
      },
      assigned_to: 'seed.member@example.com',
      assignedTo: 'seed.member@example.com',
      flags: { needsClarification: false, needsRework: false },
      attachments: [],
      version: 1,
      source: 'google_form',
      createdAt: now,
      updatedAt: now,
    })],
    [`requests/${requestId}/auditEvents/SEED-AUDIT-001`, marker({
      eventType: 'request.created',
      actorEmail: 'system:seed',
      actorType: 'apps_script',
      requestId,
      ticketNumber: requestId,
      reason: 'Dummy seed',
      createdAt: now,
    })],
    [`requests/${requestId}/communications/SEED-COMM-001`, marker({
      kind: 'confirmation',
      to: ['requester.seed@example.com'],
      cc: [],
      subject: 'Request received — SEED-REQ-2026-000001',
      textBody: 'Dummy confirmation. Safe to delete.',
      status: 'queued',
      createdBy: 'seed',
      createdAt: now,
    })],
    [`requests/${requestId}/activity/SEED-ACTIVITY-001`, marker({
      type: 'created',
      user: 'seed',
      timestamp: now,
    })],
    [`requests/${requestId}/comments/SEED-COMMENT-001`, marker({
      body: 'Dummy internal comment. Safe to delete.',
      authorEmail: 'seed.member@example.com',
      createdAt: now,
    })],
    ['routingRules/SEED-RULE-001', marker({
      name: 'Dummy keyword rule',
      enabled: false,
      priority: 100,
      conditions: { keywords: ['dummy-seed'] },
      action: { assigneeEmail: ['seed.member@example.com'] },
      createdBy: 'seed.admin@example.com',
      createdAt: now,
      updatedAt: now,
    })],
    ['webhookOutbox/SEED-OUTBOX-001', marker({
      schemaVersion: 1,
      eventType: 'request.created',
      destination: 'confirmation',
      kind: 'confirmation',
      status: 'sent',
      attempts: 1,
      maxAttempts: 5,
      eventId: 'SEED-OUTBOX-001',
      requestId,
      ticketNumber: requestId,
      payload: { event: 'task_created', ticketNumber: requestId },
      lastError: null,
      createdAt: now,
    })],
    ['webhookInbox/SEED-INBOX-001', marker({
      callbackId: 'SEED-INBOX-001',
      eventId: 'SEED-OUTBOX-001',
      status: 'sent',
      providerReference: 'dummy',
      createdAt: now,
    })],
    ['settings/general', marker({
      defaultPriority: 'medium',
      pageSize: 25,
      reminderWindowHours: 24,
      fallbackTriageOwner: 'seed.admin@example.com',
      attachmentLimitBytes: 5 * 1024 * 1024,
      schemaVersion: 1,
      updatedAt: now,
    }), { onlyIfMissing: true }],
    ['counters/requestIds', marker({
      sequences: { 2026: 0 },
      updatedAt: now,
    }), { onlyIfMissing: true }],
    ['digestRuns/SEED-DIGEST-001', marker({
      periodLabel: 'Dummy week',
      requestCount: 1,
      outboxEventId: 'SEED-OUTBOX-001',
      result: 'skipped',
      createdAt: now,
    })],
    ['notifications/SEED-NOTIF-001', marker({
      recipientEmail: 'seed.member@example.com',
      title: 'Dummy notification',
      body: 'Safe to delete.',
      read: false,
      createdAt: now,
    })],
    ['metricsDaily/SEED-2026-11-03', marker({
      date: '2026-11-03',
      requestsCreated: 1,
      requestsSolved: 0,
    })],
    ['metrics/app', marker({
      version: 1,
      requests: { total: 1, scoping: 1, open: 0, wip: 0, complete: 0, onHold: 0, deferred: 0, overdue: 0 },
      users: { active: 3, preEnrolled: 1 },
      updatedAt: now,
    }), { onlyIfMissing: true }],
    ['metrics/user_seed_member_example_com', marker({
      email: 'seed.member@example.com',
      totalAssigned: 1,
      updatedAt: now,
    })],
    ['migrationBatches/SEED-BATCH-001', marker({
      status: 'dry_run',
      sourceCount: 0,
      importedCount: 0,
      failedCount: 0,
      note: 'Dummy batch. Safe to delete.',
      createdAt: now,
    })],
  ];
}

async function seed(token) {
  const created = [];
  const skipped = [];
  for (const [path, data, options] of documents()) {
    if (options?.onlyIfMissing) {
      const existing = await request(token, 'GET', path);
      if (existing.status === 200) {
        skipped.push(path);
        continue;
      }
    }
    const result = await request(token, 'PATCH', path, { fields: encodeFields(data) });
    if (result.status >= 300) {
      const message = result.json?.error?.message || JSON.stringify(result.json);
      throw new Error(`Write failed for ${path}: HTTP ${result.status} ${message}`);
    }
    created.push(path);
  }
  console.log(`Seeded ${created.length} documents in ${PROJECT_ID} (batch ${BATCH}).`);
  created.forEach((path) => console.log(`  wrote ${path}`));
  if (skipped.length) {
    console.log('Left existing singleton documents unchanged:');
    skipped.forEach((path) => console.log(`  skipped ${path}`));
  }
}

const DELETE_PATHS = [
  'requests/SEED-REQ-2026-000001/auditEvents/SEED-AUDIT-001',
  'requests/SEED-REQ-2026-000001/communications/SEED-COMM-001',
  'requests/SEED-REQ-2026-000001/activity/SEED-ACTIVITY-001',
  'requests/SEED-REQ-2026-000001/comments/SEED-COMMENT-001',
  'requests/SEED-REQ-2026-000001',
  'users/seed.admin@example.com',
  'users/seed.member@example.com',
  'users/seed.viewer@example.com',
  'preEnrolledUsers/seed.invite@example.com',
  'intakeSubmissions/SEED-RESPONSE-001',
  'routingRules/SEED-RULE-001',
  'webhookOutbox/SEED-OUTBOX-001',
  'webhookInbox/SEED-INBOX-001',
  'digestRuns/SEED-DIGEST-001',
  'notifications/SEED-NOTIF-001',
  'metricsDaily/SEED-2026-11-03',
  'metrics/user_seed_member_example_com',
  'migrationBatches/SEED-BATCH-001',
];

async function removeSeed(token) {
  let removed = 0;
  for (const path of DELETE_PATHS) {
    const existing = await request(token, 'GET', path);
    if (existing.status === 404) continue;
    const result = await request(token, 'DELETE', path);
    if (result.status >= 300) {
      throw new Error(`Delete failed for ${path}: HTTP ${result.status}`);
    }
    removed += 1;
    console.log(`  deleted ${path}`);
  }
  for (const path of ['settings/general', 'counters/requestIds', 'metrics/app']) {
    const existing = await request(token, 'GET', path);
    const batch = existing.json?.fields?.dummySeedBatch?.stringValue;
    if (existing.status === 200 && batch === BATCH) {
      const result = await request(token, 'DELETE', path);
      if (result.status >= 300) {
        throw new Error(`Delete failed for ${path}: HTTP ${result.status}`);
      }
      removed += 1;
      console.log(`  deleted ${path}`);
    }
  }
  console.log(`Removed ${removed} dummy documents.`);
}

const token = await accessToken();
if (deleteMode) {
  await removeSeed(token);
} else {
  await seed(token);
}
