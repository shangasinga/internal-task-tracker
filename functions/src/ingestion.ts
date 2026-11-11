/**
 * HTTPS ingestFormSubmission — README §11.3 / Phase 4.
 * Authenticates Apps Script, validates payload, idempotent by sourceResponseId,
 * allocates REQ-YYYY-######, writes request + intake + audit + confirmation outbox.
 */
import type { Request } from 'firebase-functions/v2/https';
import { getDb, admin } from './shared/admin';
import {
  computeSlaDueAt,
  deriveClassification,
  formatTicketNumber,
  normalizePriority,
  validateTimeRequirementDays,
} from './shared/domain';
import { resolveRouting, type RoutingCandidate } from './shared/routing';
import { formIngestionSecret, readSecret } from './shared/secrets';

const MAX_BODY_BYTES = 256 * 1024;
const SCHEMA_VERSION = 1;

export type IntakeSource = 'google_form' | 'sheet_migration';

export interface MappedFields {
  requestType: string;
  systems: string[];
  description: string;
  department: string;
  countries: string[];
  requesterEmail: string;
  submittedPriority?: string;
  submittedAssignee?: string;
  submittedStatusRaw?: string;
  timeRequirementRaw: unknown;
  submittedAt: Date;
}

export interface IngestPayload {
  sourceResponseId: string;
  source: IntakeSource;
  suppressNotifications: boolean;
  fields: MappedFields;
  rawPayload: Record<string, unknown>;
}

function asText(value: unknown): string {
  if (Array.isArray(value)) {
    return value
      .map((v) => String(v).trim())
      .filter(Boolean)
      .join(', ');
  }
  if (value == null) return '';
  return String(value).trim();
}

function asStringArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((v) => String(v).trim()).filter(Boolean);
  }
  if (value == null || value === '') return [];
  return String(value)
    .split(/[,;|]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function firstPresent(...values: unknown[]): unknown {
  for (const value of values) {
    if (value == null || value === '') continue;
    if (Array.isArray(value) && value.length === 0) continue;
    return value;
  }
  return undefined;
}
function findAnswer(
  fields: Record<string, unknown>,
  hints: string[]
): unknown {
  const keys = Object.keys(fields);
  for (const hint of hints) {
    for (const key of keys) {
      const norm = key.toLowerCase().replace(/\s+/g, ' ').trim();
      if (!norm.includes(hint)) continue;
      const value = fields[key];
      if (value == null || value === '') continue;
      if (Array.isArray(value) && value.length === 0) continue;
      return value;
    }
  }
  return undefined;
}

function parseSubmittedAt(raw: unknown): Date {
  if (raw == null || raw === '') return new Date();
  if (raw instanceof Date) return raw;
  if (typeof raw === 'number') {
    const d = new Date(raw);
    if (!Number.isNaN(d.getTime())) return d;
  }
  const d = new Date(String(raw));
  if (Number.isNaN(d.getTime())) {
    throw Object.assign(new Error('submittedAt is invalid'), { status: 400 });
  }
  return d;
}

/** Validate shared secret header (FORM_INGESTION_SECRET). */
export function assertIngestSecret(req: Request): void {
  const expected = readSecret(formIngestionSecret, 'FORM_INGESTION_SECRET');
  if (!expected) {
    throw Object.assign(new Error('Ingestion secret is not configured'), {
      status: 503,
    });
  }
  const provided =
    req.get('x-form-ingestion-secret') ||
    req.get('X-Form-Ingestion-Secret') ||
    req.get('x-ingest-secret') ||
    (req.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!provided || provided !== expected) {
    throw Object.assign(new Error('Unauthorized'), { status: 401 });
  }
}

/**
 * Parse and map Apps Script / form payload (README §10).
 */
export function parseIngestBody(
  rawBody: unknown,
  contentLength?: string | number
): IngestPayload {
  const len =
    typeof contentLength === 'string'
      ? Number(contentLength)
      : Number(contentLength || 0);
  if (len > MAX_BODY_BYTES) {
    throw Object.assign(new Error('Payload too large'), { status: 413 });
  }

  let body: Record<string, unknown>;
  if (typeof rawBody === 'string') {
    if (Buffer.byteLength(rawBody, 'utf8') > MAX_BODY_BYTES) {
      throw Object.assign(new Error('Payload too large'), { status: 413 });
    }
    body = JSON.parse(rawBody) as Record<string, unknown>;
  } else {
    body = (rawBody || {}) as Record<string, unknown>;
  }

  const nested =
    body.fields && typeof body.fields === 'object'
      ? (body.fields as Record<string, unknown>)
      : body;

  const sourceResponseId = String(
    body.sourceResponseId ||
      body.externalResponseId ||
      body.responseId ||
      body.externalId ||
      ''
  ).trim();
  if (!sourceResponseId) {
    throw Object.assign(new Error('sourceResponseId is required'), {
      status: 400,
    });
  }

  const sourceRaw = String(body.source || '').trim().toLowerCase();
  const isMigration =
    sourceRaw === 'sheet_migration' ||
    sourceRaw === 'migration' ||
    Boolean(body.migration || body.isMigration);
  const source: IntakeSource = isMigration ? 'sheet_migration' : 'google_form';

  const suppressNotifications =
    Boolean(body.suppressNotifications) || isMigration;

  const fields: MappedFields = {
    requestType: asText(
      nested.requestType ||
        nested['What type of improvement would you like to request?'] ||
        nested.improvementType ||
        nested.type ||
        findAnswer(nested, ['type of improvement', 'improvement type']) ||
        ''
    ),
    systems: asStringArray(
      nested.systems ??
        nested['Which systems are involved?'] ??
        findAnswer(nested, ['systems are involved', 'systems involved'])
    ),
    description: asText(
      firstPresent(
        nested.description,
        nested['Describe the improvement needed'],
        nested.improvement_description,
        findAnswer(nested, [
          'describe the improvement',
          'improvement description',
          'describe',
        ])
      ) || ''
    ),
    department: asText(
      firstPresent(
        nested.department,
        nested['Which department will this benefit mostly?'],
        findAnswer(nested, ['department'])
      ) || ''
    ),
    countries: asStringArray(
      firstPresent(
        nested.countries,
        nested['Which Countries would the request be benefiting?'],
        nested.country,
        findAnswer(nested, ['countries', 'country', 'benefiting'])
      )
    ),
    requesterEmail: String(
      nested.requesterEmail ||
        nested['Email Address'] ||
        nested.email ||
        body.requesterEmail ||
        ''
    )
      .trim()
      .toLowerCase(),
    submittedPriority:
      nested.priority != null
        ? String(nested.priority)
        : nested.Priority != null
          ? String(nested.Priority)
          : undefined,
    submittedAssignee: String(
      nested.submittedAssignee ||
        nested.assignTo ||
        nested['Assign To'] ||
        nested.assign_to ||
        ''
    ).trim(),
    submittedStatusRaw:
      nested.status != null
        ? String(nested.status)
        : nested.Status != null
          ? String(nested.Status)
          : undefined,
    timeRequirementRaw:
      nested.timeRequirementDays ??
      nested.timeRequirement ??
      nested['Time requirement'] ??
      nested.estimated_closure_days ??
      nested.days,
    submittedAt: parseSubmittedAt(
      body.submittedAt || nested.submittedAt || nested.Timestamp || nested.timestamp
    ),
  };

  return {
    sourceResponseId,
    source,
    suppressNotifications,
    fields,
    rawPayload: body,
  };
}

export interface IngestResult {
  requestId: string;
  ticketNumber: string;
  created: boolean;
  needsReview: boolean;
  processingStatus: 'processed' | 'needs_review';
}

async function loadEligibleUser(
  email: string
): Promise<RoutingCandidate | null> {
  const key = email.trim().toLowerCase();
  if (!key) return null;
  const snap = await getDb().collection('users').doc(key).get();
  if (!snap.exists) {
    return { email: key, displayName: key, eligible: false };
  }
  const data = snap.data() || {};
  const role = String(data.role || '');
  const status = String(data.status || '');
  const eligible =
    status === 'active' && (role === 'admin' || role === 'member');
  return {
    email: key,
    displayName: String(data.displayName || key),
    eligible,
  };
}

/**
 * Idempotent form ingestion transaction.
 * Replay of the same sourceResponseId returns the original request.
 */
export async function processFormIngestion(
  payload: IngestPayload
): Promise<IngestResult> {
  const firestore = getDb();
  const intakeRef = firestore
    .collection('intakeSubmissions')
    .doc(payload.sourceResponseId);

  const existing = await intakeRef.get();
  if (existing.exists) {
    const data = existing.data() || {};
    const status = String(data.processingStatus || 'processed');
    return {
      requestId: String(data.requestId || ''),
      ticketNumber: String(data.ticketNumber || ''),
      created: false,
      needsReview: status === 'needs_review' || Boolean(data.needsReview),
      processingStatus: status === 'needs_review' ? 'needs_review' : 'processed',
    };
  }

  const daysError = validateTimeRequirementDays(payload.fields.timeRequirementRaw);
  const needsReview = Boolean(daysError);
  const processingStatus: 'processed' | 'needs_review' = needsReview
    ? 'needs_review'
    : 'processed';
  const days = needsReview ? null : Number(payload.fields.timeRequirementRaw);
  const priority = normalizePriority(payload.fields.submittedPriority);
  const classification = days != null ? deriveClassification(days) : null;
  const submittedAt = payload.fields.submittedAt;
  const year = submittedAt.getUTCFullYear();
  const counterRef = firestore.collection('counters').doc('requestIds');
  const yearKey = String(year);

  // Routing context (form assignee + fallback). Specific/keyword rule matching
  // is applied when rules exist; empty match lists defer to form → fallback.
  const settingsSnap = await firestore.collection('settings').doc('general').get();
  const settings = settingsSnap.data() || {};
  const fallbackEmail = String(
    settings.fallbackTriageOwner || settings.fallbackOwnerEmail || ''
  ).trim();
  const formAssignee = payload.fields.submittedAssignee
    ? await loadEligibleUser(payload.fields.submittedAssignee)
    : null;
  const fallbackOwner = fallbackEmail
    ? await loadEligibleUser(fallbackEmail)
    : null;
  const routing = resolveRouting({
    matchingSpecificRules: [],
    matchingKeywordRules: [],
    formAssignee,
    fallbackOwner,
  });

  const result = await firestore.runTransaction(async (tx) => {
    const again = await tx.get(intakeRef);
    if (again.exists) {
      const data = again.data() || {};
      const status = String(data.processingStatus || 'processed');
      return {
        requestId: String(data.requestId || ''),
        ticketNumber: String(data.ticketNumber || ''),
        created: false,
        needsReview: status === 'needs_review' || Boolean(data.needsReview),
        processingStatus:
          status === 'needs_review'
            ? ('needs_review' as const)
            : ('processed' as const),
      };
    }

    const counterSnap = await tx.get(counterRef);
    const sequences =
      (counterSnap.exists &&
        (counterSnap.data()?.sequences as Record<string, number> | undefined)) ||
      {};
    const next = (Number(sequences[yearKey] || 0) || 0) + 1;
    const ticketNumber = formatTicketNumber(year, next);
    // Use ticket number as document ID for stable lookups.
    const requestRef = firestore.collection('requests').doc(ticketNumber);

    const slaDueAt = days != null ? computeSlaDueAt(submittedAt, days, 0) : null;

    const assignment = routing
      ? {
          userEmail: routing.assigneeEmail,
          displayName: routing.displayName,
          assignedBy: 'system:ingest',
          source: routing.source,
          ruleId: routing.ruleId || null,
          reason: routing.reason,
          manualAssignmentLock: false,
          assignedAt: admin.firestore.Timestamp.fromDate(submittedAt),
        }
      : null;

    const requestDoc: Record<string, unknown> = {
      schemaVersion: SCHEMA_VERSION,
      ticketNumber,
      sourceResponseId: payload.sourceResponseId,
      requestType: payload.fields.requestType,
      systems: payload.fields.systems,
      description: payload.fields.description,
      department: payload.fields.department,
      countries: payload.fields.countries,
      requesterEmail: payload.fields.requesterEmail,
      submittedPriority: payload.fields.submittedPriority || null,
      submittedAssignee: payload.fields.submittedAssignee || null,
      submittedStatusRaw: payload.fields.submittedStatusRaw || null,
      priority,
      status: 'scoping',
      timeRequirementDays: days,
      classification,
      needsReview,
      needsReviewReason: daysError || null,
      submittedAt: admin.firestore.Timestamp.fromDate(submittedAt),
      slaDueAt: slaDueAt
        ? admin.firestore.Timestamp.fromDate(slaDueAt)
        : null,
      slaState: 'on_track',
      totalPausedMilliseconds: 0,
      assignment,
      flags: {
        needsClarification: needsReview,
        needsRework: false,
      },
      attachments: [],
      version: 1,
      source: payload.source,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    };

    tx.set(
      counterRef,
      {
        sequences: { ...sequences, [yearKey]: next },
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      },
      { merge: true }
    );
    tx.set(requestRef, requestDoc);

    tx.set(intakeRef, {
      source: payload.source,
      externalResponseId: payload.sourceResponseId,
      rawPayload: payload.rawPayload,
      processingStatus,
      requestId: requestRef.id,
      ticketNumber,
      errorCode: needsReview ? 'INVALID_TIME_REQUIREMENT' : null,
      errorMessage: daysError || null,
      needsReview,
      receivedAt: admin.firestore.FieldValue.serverTimestamp(),
      processedAt: admin.firestore.FieldValue.serverTimestamp(),
      schemaVersion: SCHEMA_VERSION,
    });

    const auditRef = requestRef.collection('auditEvents').doc();
    tx.set(auditRef, {
      eventType: 'request.created',
      actorEmail: 'system:ingest',
      actorType: payload.source === 'sheet_migration' ? 'migration' : 'apps_script',
      requestId: requestRef.id,
      ticketNumber,
      changes: [
        { field: 'status', previousValue: null, newValue: 'scoping' },
        { field: 'ticketNumber', previousValue: null, newValue: ticketNumber },
      ],
      reason: needsReview ? daysError : 'Form ingestion',
      sourceEventId: payload.sourceResponseId,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
    });

    // Confirmation outbox: skip for migration and needs_review (no current notifications).
    if (!payload.suppressNotifications && !needsReview) {
      const outboxRef = firestore.collection('webhookOutbox').doc();
      tx.set(outboxRef, {
        schemaVersion: SCHEMA_VERSION,
        eventType: 'request.created',
        destination: 'confirmation',
        requestId: requestRef.id,
        ticketNumber,
        payload: {
          schemaVersion: SCHEMA_VERSION,
          eventId: `${requestRef.id}:confirmation:${payload.sourceResponseId}`,
          eventType: 'request.created',
          occurredAt: submittedAt.toISOString(),
          requestId: requestRef.id,
          ticketNumber,
          data: {
            requesterEmail: payload.fields.requesterEmail,
            requestType: payload.fields.requestType,
            description: payload.fields.description,
            priority,
          },
        },
        status: 'pending',
        attempts: 0,
        nextRetryAt: admin.firestore.FieldValue.serverTimestamp(),
        leaseOwner: null,
        leaseExpiresAt: null,
        lastError: null,
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
      });
    }

    return {
      requestId: requestRef.id,
      ticketNumber,
      created: true,
      needsReview,
      processingStatus,
    };
  });

  return result;
}

export { formIngestionSecret };
