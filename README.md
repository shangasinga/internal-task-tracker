# Automation Request Tracker — Cursor Build Pack

**Document status:** Build-ready product and technical specification — Version 2
**Prepared:** 2026-10-30
**Target team:** 9–14 internal users
**Expected intake:** Approximately 400 new requests per month
**Cloud budget:** Target below USD 15/month, with a normal operating target of USD 0–10/month
**Primary stack:** React, Vite, TypeScript, Tailwind CSS, Firebase Authentication, Cloud Firestore, Firebase Cloud Functions, Firebase Hosting, Google Apps Script, Zapier, and Cloudinary
**Version 2 changes:** Cloud Functions restored as the trusted backend; Apps Script refined to Form/Sheets adapters; six Zapier integrations; requester notifications added for Solved, Deferred, and On Hold. All other agreed requirements remain unchanged.

---

## 1. How Cursor must use this document

This is the authoritative baseline for building the application from scratch. Implement the system in the phases defined in Section 18. Do not build every feature simultaneously and do not treat a visually complete screen as evidence that a feature is complete.

For every implementation phase, Cursor must:

1. Read this document and inspect the current repository.
2. Summarize the requirements, files to be changed, and tests to be added.
3. Implement the smallest complete vertical slice for that phase.
4. Add or update automated tests.
5. Run formatting, linting, strict TypeScript checks, unit tests, integration tests, Security Rules tests, and the production build where applicable.
6. Compare actual results with the phase success gate.
7. Record any deviation explicitly.
8. Stop and correct failures before beginning the next phase.

Never weaken authorization, disable tests, expose secrets, remove validation, or replace a required integration with a permanent mock merely to make a phase pass. Development mocks are acceptable only in the test environment and must not be presented as production functionality.

### 1.1 Non-negotiable architecture constraints

- Use **Firebase Cloud Functions** as the trusted backend for secure form ingestion, Zapier delivery and retries, SLA processing, scheduled jobs, Zapier callbacks, and Cloudinary signing.
- Use **Google Apps Script** only where it adds clear value: the existing Google Form submit trigger and Google Sheets migration/export adapters.
- Cloud Functions may be implemented as Cloud Run functions; their standard deployment dependencies, including Cloud Build and Artifact Registry, are permitted and must be included in cost monitoring.
- Use Cloud Scheduler for SLA checks, deferral reviews, digest generation, and outbox retry processing.
- Do **not** introduce an always-on server, Compute Engine, Kubernetes, Cloud SQL, or a load balancer.
- Configure request-driven functions to scale to zero; do not configure always-on minimum instances without a new cost review.
- Keep Zapier URLs, Cloudinary secrets, service-account credentials, and callback secrets out of the browser bundle.
- Use cursor-based server pagination and bounded client caching for Firestore access.
- Keep Cloudinary attachments optional; Google Docs documentation is preferred.
- Do not enable paid Firestore backups, point-in-time recovery, Cloud Storage, or a named additional Firestore database without a new cost review.
- Do not duplicate the same trusted business operation in both Apps Script and Cloud Functions.

---

## 2. Product summary

The Automation Request Tracker is an internal team application that receives automation and improvement requests from an existing Google Form, converts them into uniquely identified work items, supports assignment and lifecycle tracking, calculates simple SLAs, sends communications through Zapier, and requires implementation documentation before work can be marked Solved.

The application replaces the Google Sheet as the operational source of truth. The Google Form remains unchanged for requesters. The historical Sheet becomes an import source and read-only archive after cutover.

### 2.1 Users and access

- The application is internal only.
- There is no requester portal and no public account registration.
- Team size is expected to remain between 9 and 14 users.
- Authentication uses Google Sign-In through Firebase Authentication.
- Only Google accounts preapproved in the `users` collection can access application data.
- Requesters interact through the Google Form and emails only.

### 2.2 Roles

| Role | Permissions |
| --- | --- |
| Administrator | All member permissions, user administration, routing rules, settings, migration, integration retry, and administrative overrides |
| Member | View and edit requests, self-assign, assign, reassign, update workflow, send follow-ups, upload attachments, and maintain solved documentation |
| Viewer | Read-only access to authorized requests and dashboards |

Only active Administrators and Members may receive request assignments.

---

## 3. Agreed business rules

### 3.1 Priority

Supported values are:

- `low`
- `medium`
- `high`

`medium` is the default when a submission has no valid priority. Priority affects queue ordering, visual urgency, filtering, and reporting. It does not create a second resolution SLA.

### 3.2 Time requirement and classification

`timeRequirementDays` is required and must be an integer from 1 through 90.

| Days | Derived classification | Display label |
| ---: | --- | --- |
| 1–21 | `very_short` | Very Short |
| 22–29 | `short_term` | Short-term |
| 30–90 | `project` | Project |

Classification is always derived from the time requirement. Users cannot edit classification independently. Values above 90 are rejected or sent to intake review; they must never be silently reduced to 90.

“Project” is a label, filter, and alternative view only. Do not create project milestones, child tasks, or a separate project-management module.

### 3.3 Resolution SLA

Use calendar days:

```text
slaDueAt = submittedAt + timeRequirementDays + accumulatedPausedDuration
```

- Store all timestamps in UTC.
- Display deadlines in the user's WAT or EAT profile/browser timezone.
- Priority does not change the resolution deadline.
- Scoping and WIP keep the SLA running.
- On Hold and Deferred pause the SLA.
- Solved stops the SLA.
- Due-soon reminders occur 24 hours before the adjusted deadline.
- A due reminder occurs when the deadline is reached.
- Avoid repeated daily overdue emails in the MVP; retain the visual Overdue state.
- Requests On Hold or Deferred do not receive ordinary due-soon or overdue reminders while paused.

### 3.4 Status model

Canonical values:

```text
scoping
wip
on_hold
deferred
solved
closed
```

Use **Solved** as the only completion label. Do not introduce `complete`, `completed`, or `solve` as additional values.

| Status | Meaning | SLA |
| --- | --- | --- |
| Scoping | Requirements, feasibility, and ownership are being established | Running |
| WIP | Active implementation | Running |
| On Hold | Temporarily blocked by a dependency or clarification | Paused |
| Deferred | Intentionally postponed pending later review | Paused |
| Solved | Implementation and required documentation are complete | Stopped |
| closed | task is closed by admin | Stopped |

Allowed transitions:

```text
scoping → wip
scoping/wip → on_hold
scoping/wip → deferred
on_hold → statusBeforePause
deferred → scoping
scoping/wip → solved
solved → wip through Reopen
```

Rules:

- On Hold requires a reason.
- Deferred requires a reason and `deferralReviewDate`.
- On Hold resumes to `statusBeforePause`.
- Deferred resumes to Scoping.
- Work On Hold or Deferred must be resumed before it can be Solved.
- Reopen requires a reason and returns the request to WIP.
- Reopening retains documentation and history.
- Closed requires a reason, can be done by administrators or members only.
- Every transition records actor, timestamp, old status, new status, and reason where required.

### 3.5 Assignment and routing

Members can:

- Assign an eligible request to themselves.
- Assign a request to another active Administrator or Member.
- Reassign a request away from another user, with a reason.

Manual assignment sets `manualAssignmentLock: true`. Automatic routing must never overwrite manual assignment.

Routing precedence:

```text
1. Existing manual assignment
2. Specific multi-field routing rule
3. General keyword routing rule
4. Validated form “Assign To” value
5. Fallback triage owner
```

Store the assignment source and matched rule for transparency. Viewers and disabled users cannot receive assignments.

### 3.6 Solved documentation

Before a request can become Solved, it must identify all software used:

- Zapier
- Make
- Sunkinghub
- Kazi
- Other

Requirements:

- At least one software entry.
- Other requires a custom software name.
- Every software entry requires at least one labelled HTTP/HTTPS link.
- Multiple links per software entry are supported.
- A Google Docs documentation link is required.
- The user must confirm that relevant team members have document access.
- Documentation can be drafted before completion.
- Reopening does not delete documentation.
- Secrets, passwords, tokens, and API keys must never be entered in documentation fields.

---

## 4. Functional scope

### 4.1 MVP features

1. Administrator-provisioned users and Google-only authentication.
2. Existing Google Form ingestion with complete field mapping.
3. Raw intake retention, validation, and duplicate prevention.
4. Transaction-safe unique Request IDs such as `REQ-2026-000142`.
5. Paginated request list, filters, and request-detail view.
6. Priority, time requirement, classification, and SLA management.
7. Self-assignment, assignment, reassignment, and automatic routing.
8. Scoping, WIP, On Hold, Deferred, and Solved workflow.
9. Clarification and rework flags.
10. Immutable audit timeline.
11. Internal comments.
12. Zapier confirmation and assignment emails.
13. In-app follow-up composer with To, CC, subject, message, request summary, and preview.
14. Reliable webhook outbox, retries, and Zapier callbacks.
15. Mandatory solved documentation.
16. Optional Cloudinary attachments with a 10 MB per-file maximum.
17. SLA, deferral-review, and weekly-digest automation.
18. Requester email notifications when a request is Solved, Deferred, or placed On Hold.
19. Operational analytics and CSV export.
20. Historical Google Sheets migration and reconciliation.

### 4.2 Explicitly deferred

- Requester accounts or portal.
- AI-based routing.
- Full-text search infrastructure.
- Advanced project management.
- Automatic verification of private Zapier, Make, or Google Docs content.
- Native mobile applications.
- BigQuery or a separate analytics warehouse.
- Paid point-in-time recovery or managed Firestore backups.
- Complex working-hour and public-holiday calendars.

---

## 5. Low-cost architecture

### 5.1 Architecture diagram

```text
Existing Google Form
        ↓ installable form-submit trigger
Google Apps Script — lightweight form adapter
        ↓ authenticated HTTPS request
Cloud Function: ingestFormSubmission
        ├─ Validate and normalize submission
        ├─ Deduplicate intake
        ├─ Allocate Request ID
        ├─ Derive classification and SLA
        ├─ Apply routing
        └─ Write request, audit, and outbox records
        ↓
Cloud Firestore ←→ React application
        ↑               ├─ Firebase Google Authentication
        │               ├─ Paginated queries and client cache
        │               ├─ Request mutations and atomic audit records
        │               └─ Direct Cloudinary upload after function-signed authorization
        │
        ├─ Firestore-triggered Cloud Function → Zapier → Email provider
        ├─ Cloud Scheduler → Cloud Functions for SLA, retries, reviews, and digest
        ├─ HTTPS Cloud Function ← Zapier callbacks
        └─ HTTPS/callable Cloud Function for Cloudinary signing and deletion

Firebase Hosting serves only the static React production build.
Google Apps Script also supports bounded historical Sheet migration by calling
the same secured ingestion function with migration semantics.
```

### 5.2 Responsibility split

Cloud Functions own all trusted application backend behavior. Apps Script does not maintain a second Firestore administrative backend.

| Operation | React | Cloud Functions | Apps Script |
| --- | ---: | ---: | ---: |
| Read authorized request pages | Yes | As needed | No |
| Update permitted request fields | Yes, under Rules | Trusted operations | No |
| Capture Google Form event | No | No | Yes |
| Validate and ingest submission | No | Yes | Forwards only |
| Allocate Request ID | No | Yes | No |
| Store Zapier secret | No | Yes | No |
| Deliver and retry webhooks | No | Yes | No |
| Run SLA and digest schedules | No | Yes, through Cloud Scheduler | No |
| Process Zapier callbacks | No | Yes | No |
| Sign Cloudinary uploads | No | Yes | No |
| Read historical Sheet rows | No | No | Yes |
| Migrate historical rows | No | Yes, through ingestion endpoint | Forwards bounded batches |

### 5.3 Why this refinement is preferred

- The existing Google Form remains unchanged, while Apps Script provides its native installable trigger.
- A single Cloud Functions backend owns validation, transactions, idempotency, routing, and integration behavior.
- Zapier delivery can start immediately from Firestore triggers rather than waiting for an Apps Script polling cycle.
- SLA processing and retries can use Cloud Scheduler with centralized monitoring.
- Cloudinary signing and callback authentication use the same backend identity and secret-management model as the other trusted operations.
- Historical migration reuses the production ingestion contract instead of duplicating request-creation logic.

### 5.4 Runtime and operational limits

- Use second-generation Cloud Run functions with request-based scaling and minimum instances set to zero.
- Keep functions small, single-purpose, and bounded by explicit timeouts and memory limits.
- Process outbox retries in bounded batches, initially 25 per run.
- Run SLA checks every 15 minutes against relevant active requests only.
- Run deferral review checks daily and the weekly digest once per week.
- Use idempotency keys for intake, outbox delivery, callbacks, schedules, and migration.
- Avoid unbounded retries, recursive event generation, and full-collection scans.
- Monitor function invocations, execution time, errors, Cloud Build usage, and Artifact Registry storage alongside Firestore usage.

---

## 6. Technology and repository structure

### 6.1 Required technologies

- React and Vite.
- TypeScript with strict mode.
- Tailwind CSS.
- Firebase Web SDK for Authentication and Firestore.
- Firebase Hosting for static hosting.
- TanStack Query for bounded query caching, deduplication, pagination state, and invalidation.
- Firestore persistent local cache where appropriate for managed team devices.
- Zod or equivalent shared schema validation.
- Vitest and React Testing Library.
- Playwright for end-to-end tests.
- Firebase Emulator Suite for Auth, Firestore, Hosting, and Security Rules tests.
- Google Apps Script with TypeScript source and clasp for deployment.
- Local or ordinary CI checks for application quality. Standard Cloud Build and Artifact Registry use is permitted only as part of Cloud Functions deployment.

### 6.2 Recommended monorepo

```text
request-tracker/
├─ apps/
│  ├─ web/
│  │  ├─ src/
│  │  │  ├─ app/
│  │  │  ├─ components/
│  │  │  ├─ features/
│  │  │  │  ├─ auth/
│  │  │  │  ├─ requests/
│  │  │  │  ├─ assignments/
│  │  │  │  ├─ workflow/
│  │  │  │  ├─ communications/
│  │  │  │  ├─ documentation/
│  │  │  │  ├─ attachments/
│  │  │  │  ├─ analytics/
│  │  │  │  └─ admin/
│  │  │  ├─ lib/
│  │  │  └─ test/
│  │  └─ package.json
│  └─ script/
│     ├─ src/
│     │  ├─ form-trigger.ts
│     │  ├─ ingestion-client.ts
│     │  └─ sheet-migration.ts
│     └─ appsscript.json
├─ functions/
│  ├─ src/
│  │  ├─ ingestion.ts
│  │  ├─ outbox.ts
│  │  ├─ scheduler.ts
│  │  ├─ callbacks.ts
│  │  ├─ cloudinary.ts
│  │  └─ shared/
│  └─ package.json
├─ packages/
│  ├─ contracts/
│  └─ domain/
├─ firebase/
│  ├─ firestore.rules
│  └─ firestore.indexes.json
├─ docs/
├─ scripts/
├─ firebase.json
├─ package.json
└─ README.md
```

Use one TypeScript `functions/` deployment package and request-driven Cloud Run functions. Do not introduce a separate always-on backend service.

### 6.3 Required quality scripts

Provide scripts equivalent to:

```text
npm run format:check
npm run lint
npm run typecheck
npm run test
npm run test:rules
npm run test:integration
npm run test:e2e
npm run build
```

CI should run these checks without deploying to Google Cloud Build.

---

## 7. Firestore data model

Use the default Firestore Standard database in a deliberately selected single region. Do not create a named additional database. Use server timestamps for persisted times and integer schema versions for future migrations.

### 7.1 `users/{emailKey}`

`emailKey` is the normalized lowercase Google email. This supports preapproval before the user has a Firebase Auth UID.

```typescript
type UserRole = "admin" | "member" | "viewer";
type UserStatus = "invited" | "active" | "disabled";

interface AppUser {
  email: string;
  displayName: string;
  role: UserRole;
  status: UserStatus;
  authUid?: string;
  timezone?: string; // IANA name, for example Africa/Lagos or Africa/Nairobi
  invitedBy: string;
  invitedAt: Timestamp;
  lastLoginAt?: Timestamp;
  createdAt: Timestamp;
  updatedAt: Timestamp;
  schemaVersion: number;
}
```

Rules:

- Normalize email before every lookup.
- Link `authUid` on first valid sign-in.
- Administrators can invite, disable, re-enable, and change roles.
- Prevent disabling or demoting the last active Administrator.
- Role and status changes require audit records.
- Firebase route guards are only a user-experience measure; Security Rules remain authoritative.

### 7.2 `intakeSubmissions/{externalResponseId}`

```typescript
interface IntakeSubmission {
  source: "google_form" | "sheet_migration";
  externalResponseId: string;
  rawPayload: Record<string, unknown>;
  processingStatus: "received" | "processed" | "needs_review" | "failed";
  requestId?: string;
  errorCode?: string;
  errorMessage?: string;
  receivedAt: Timestamp;
  processedAt?: Timestamp;
  schemaVersion: number;
}
```

The external response ID is the idempotency key. Repeated processing of the same response must reference the original request rather than create a duplicate.

### 7.3 `requests/{requestId}`

```typescript
type Priority = "low" | "medium" | "high";
type RequestStatus = "scoping" | "wip" | "on_hold" | "deferred" | "solved";
type Classification = "very_short" | "short_term" | "project";
type SlaState =
  | "on_track"
  | "due_soon"
  | "overdue"
  | "paused"
  | "completed_on_time"
  | "completed_late";

interface Assignment {
  userEmail: string;
  displayName: string;
  assignedBy: string;
  source: "manual" | "rule" | "form" | "fallback";
  ruleId?: string;
  reason?: string;
  manualAssignmentLock: boolean;
  assignedAt: Timestamp;
}

interface ImplementationLink {
  label: string;
  url: string;
  linkType?: "zap" | "scenario" | "project" | "supporting_resource";
}

interface SoftwareUsage {
  tool: "zapier" | "make" | "sunkinghub" | "kazi" | "other";
  customSoftwareName?: string;
  links: ImplementationLink[];
}

interface AutomationDocumentation {
  softwareUsed: SoftwareUsage[];
  googleDocUrl: string;
  documentationTitle?: string;
  processOwnerEmail: string;
  accessConfirmed: boolean;
  documentedBy: string;
  documentedAt: Timestamp;
  updatedAt: Timestamp;
}

interface AttachmentMetadata {
  cloudinaryAssetId: string;
  cloudinaryPublicId: string;
  secureUrl: string;
  resourceType: "image" | "raw" | "video";
  format: string;
  originalFilename: string;
  bytes: number;
  uploadedBy: string;
  createdAt: Timestamp;
}

interface TrackerRequest {
  ticketNumber: string;
  sourceResponseId: string;

  requestType: string;
  systems: string[];
  description: string;
  department: string;
  countries: string[];
  requesterEmail: string;
  submittedPriority?: string;
  submittedAssignee?: string;

  priority: Priority;
  status: RequestStatus;
  timeRequirementDays: number;
  classification: Classification;

  submittedAt: Timestamp;
  slaDueAt: Timestamp;
  slaState: SlaState;
  slaPausedAt?: Timestamp;
  totalPausedMilliseconds: number;

  statusBeforePause?: "scoping" | "wip";
  statusReason?: string;
  deferralReviewDate?: Timestamp;

  assignment?: Assignment;
  /** Contributors who helped solve the request (max 4). The single
   * `assignment` remains accountable for SLA notifications and completion
   * metrics; participants exist for workload visibility only. */
  participants?: string[];
  flags: {
    needsClarification: boolean;
    needsRework: boolean;
  };

  automationDocumentation?: AutomationDocumentation;
  attachments: AttachmentMetadata[];

  createdAt: Timestamp;
  updatedAt: Timestamp;
  solvedAt?: Timestamp;
  reopenedAt?: Timestamp;
  version: number;
  schemaVersion: number;
}
```

Implementation requirements:

- Use `version` for optimistic concurrency checks.
- Recalculate classification whenever `timeRequirementDays` changes.
- Recalculate SLA through the shared domain service, not through duplicated UI logic.
- Do not store attachment binaries in Firestore.
- Keep email bodies in communications, not in the main request document.
- Do not allow requesters to control initial workflow status through the form.

### 7.4 Request subcollections

#### `requests/{requestId}/auditEvents/{eventId}`

```typescript
interface AuditEvent {
  eventType: string;
  actorEmail: string;
  actorType: "user" | "apps_script" | "migration";
  requestId: string;
  ticketNumber: string;
  changes?: Array<{
    field: string;
    previousValue?: unknown;
    newValue?: unknown;
  }>;
  reason?: string;
  sourceEventId?: string;
  createdAt: Timestamp;
}
```

Audit events are append-only to browser users. Never store secrets in before/after values.

#### `requests/{requestId}/communications/{communicationId}`

```typescript
interface Communication {
  kind: "confirmation" | "assignment" | "sla" | "follow_up" | "digest" | "requester_status";
  to: string[];
  cc: string[];
  subject: string;
  textBody: string;
  htmlBody?: string;
  status: "queued" | "sending" | "sent" | "failed";
  outboxEventId?: string;
  providerReference?: string;
  errorMessage?: string;
  createdBy: string;
  createdAt: Timestamp;
  sentAt?: Timestamp;
}
```

A successful Zapier callback means Sent or Accepted by the email provider, not guaranteed delivery.

#### `requests/{requestId}/comments/{commentId}`

```typescript
interface InternalComment {
  body: string;
  authorEmail: string;
  createdAt: Timestamp;
  editedAt?: Timestamp;
}
```

Comments are internal only. Add edit history if comment editing is enabled.

### 7.5 `routingRules/{ruleId}`

```typescript
interface RoutingRule {
  name: string;
  enabled: boolean;
  priority: number;
  conditions: {
    requestTypes?: string[];
    systems?: string[];
    departments?: string[];
    countries?: string[];
    keywords?: string[];
  };
  action: {
    assigneeEmail: string[];
  };
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}
```

Specific multi-field rules run before general keyword rules. Give every rule a unique evaluation priority. Record the matched rule ID on assignment.

### 7.6 `webhookOutbox/{eventId}`

```typescript
interface WebhookOutboxItem {
  schemaVersion: number;
  eventType: string;
  destination:
    | "confirmation"
    | "assignment"
    | "sla"
    | "follow_up"
    | "digest"
    | "requester_status";
  requestId?: string;
  ticketNumber?: string;
  payload: Record<string, unknown>;
  status: "pending" | "sending" | "sent" | "failed";
  attempts: number;
  nextRetryAt?: Timestamp;
  lastError?: string;
  createdAt: Timestamp;
  sentAt?: Timestamp;
}
```

The browser may create only permitted event types in an atomic operation with its corresponding request mutation. Cloud Functions control delivery status and retry metadata.

### 7.7 `webhookInbox/{callbackId}`

Stores callback IDs, payload hashes, processing results, and timestamps. A repeated callback ID must return success without reapplying side effects.

### 7.8 Other collections

- `settings/general`: default priority, page size, reminder window, fallback triage owner, attachment limit, and schema version.
- `counters/requestIds`: transaction-safe sequences by year.
- `digestRuns/{runId}`: reporting period, request counts, outbox event, and result.
- `notifications/{notificationId}`: optional in-app notifications for assignees and administrators.
- `metricsDaily/{date}`: optional bounded aggregates if dashboard aggregation queries become costly.
- `migrationBatches/{batchId}`: dry-run status, source counts, imported counts, failures, checkpoints, and reconciliation.

No `projects` collection is required.

---

## 8. Query, pagination, cache, and index design

### 8.1 Read controls

- Default request-list page size: 25 documents.
- Use `limit()` and `startAfter()` cursor pagination.
- Never use offset pagination.
- Never load the full requests collection for client-side filtering or reporting.
- Default list: active requests sorted by most recently updated.
- Historical queries require explicit date/status filters.
- Use `getDocs()` for ordinary list pages rather than permanent listeners.
- Use a real-time listener only for the currently open request detail where live updates are valuable.
- Remove listeners immediately on navigation or unmount.
- Do not attach listeners to audit-heavy historical dashboards.

### 8.2 Client cache

Use TanStack Query to:

- Deduplicate concurrent identical queries.
- Cache page results by filter, sort, and cursor key.
- Keep list data fresh for a bounded period, initially 60 seconds.
- Disable automatic refetch-on-focus for expensive list and dashboard queries by default.
- Provide an explicit Refresh action.
- Invalidate affected request and dashboard keys after successful mutations.
- Prefetch only the next page when there is a demonstrated user benefit.

Enable Firestore persistent local caching only on managed team devices. Provide a clear sign-out and shared-device policy. Cached authorization must never be treated as permission after a user is disabled; server Security Rules still decide access.

### 8.3 Initial composite indexes

Create indexes only for implemented queries. Expected combinations include:

- `status` + `updatedAt desc`
- `assignment.userEmail` + `status` + `updatedAt desc`
- `priority` + `status` + `submittedAt desc`
- `classification` + `submittedAt desc`
- `slaState` + `slaDueAt asc`
- `status` + `slaDueAt asc`
- `department` + `submittedAt desc`
- `requestType` + `submittedAt desc`
- `submittedAt desc` + `status`

Remove unused indexes during review because indexes consume storage.

### 8.4 Search limitations

MVP search supports:

- Exact Request ID.
- Exact requester email.
- Filters for system, department, request type, assignee, status, priority, classification, and date.

Do not pretend that client-side filtering of one page is global full-text search. Add a dedicated search design only if real usage requires it.

---

## 9. Authentication, authorization, and Security Rules

### 9.1 Sign-in flow

1. Administrator creates a `users/{emailKey}` record with Invited status.
2. User selects Sign in with Google.
3. Firebase Authentication verifies the Google account.
4. Application reads the matching users record.
5. Missing or Disabled records are denied and signed out.
6. First valid sign-in links `authUid`, changes status to Active, and records `lastLoginAt`.
7. Firestore Security Rules independently validate the same allowlist for data access.

Only Google sign-in is enabled. Anonymous, password, phone, and public self-registration flows remain disabled.

### 9.2 Rules helper intent

Implement and test Rules helpers equivalent to:

```text
isSignedIn()
currentUserEmail()
currentUserRecord()
isActiveUser()
hasRole("admin" | "member" | "viewer")
isAdmin()
isMemberOrAdmin()
isAssigneeEligible(email)
```

Rules must deny by default. A client-side role check is never a substitute.

### 9.3 Authorization matrix

| Resource/action | Admin | Member | Viewer | Unauthenticated |
| --- | ---: | ---: | ---: | ---: |
| Read requests | Yes | Yes | Yes | No |
| Edit permitted request fields | Yes | Yes | No | No |
| Self-assign/reassign | Yes | Yes | No | No |
| Send follow-up | Yes | Yes | No | No |
| Manage own documentation drafts | Yes | Yes | No | No |
| Manage users | Yes | No | No | No |
| Manage routing/settings | Yes | No | No | No |
| Write audit events directly | Only as validated atomic mutation | Same | No | No |
| Modify/delete audit history | No | No | No | No |
| Update outbox delivery state | No; Cloud Functions only | No | No | No |
| Create intake request | No; ingestion Cloud Function only | No | No | No |
| Close request | Yes | Yes | No | No |

### 9.4 Mutation integrity

Where feasible, use batched writes plus `getAfter()` in Security Rules to ensure:

- The request version increments exactly once.
- `updatedAt` and `updatedBy` are correct.
- Derived fields match the shared business rules.
- Required audit events accompany request mutations.
- Outbox events use permitted destinations and event types.
- A browser cannot mark an outbox item Sent.
- A browser cannot allocate Request IDs or alter intake processing records.

### 9.5 Solved and Closed enforcement

Both shared domain validation and Firestore Rules must reject a Solved transition unless:

- The previous status is Scoping or WIP.
- Documentation contains at least one software entry.
- Every Other entry has a custom name.
- Every software entry has at least one valid labelled link.
- A Google Docs URL is present.
- `accessConfirmed` is true.
- `documentedBy`, `documentedAt`, and process owner are present.

Closed requests can't be reopen as they can't be changed to WIP or other

Test direct SDK attempts to bypass the UI.

### 9.6 Cloud Functions administrative access

Cloud Functions run with a least-privilege service identity. Store secrets in the backend secret configuration, never in source control. Because administrative access bypasses Security Rules, every privileged function requires explicit validation, logging, idempotency, and caller authentication. Apps Script receives only the ingestion credential and cannot perform general Firestore administrative operations.

---

## 10. Google Form and historical field mapping

| Form column | Target |
| --- | --- |
| Timestamp | `submittedAt`, converted to UTC using the correct source timezone |
| What type of improvement would you like to request? | `requestType` |
| Which systems are involved? | `systems[]` |
| Describe the improvement needed | `description` |
| Which department will this benefit mostly? | `department` |
| Which Countries would the request be benefiting? | `countries[]` |
| Email Address | normalized `requesterEmail` |
| Time requirement | parsed and validated `timeRequirementDays`(is empty at submission, updated in the app) |
| Priority | `priority`, defaulting to Medium when invalid/missing |
| Status | retain as raw submitted metadata only |
| Assign To | `submittedAssignee`, used only at the routing fallback stage |

Keep the original payload in `intakeSubmissions` for troubleshooting and migration reconciliation.

Invalid time requirements, unrecognized required values, or unprocessable rows must produce `needs_review` with a clear error. Do not discard the submission and do not silently invent missing values.

---

## 11. Cloud Functions and Apps Script services

### 11.1 Protected configuration

Store production secrets in the Cloud Functions secret configuration, backed by Secret Manager where appropriate. Keep environment-specific values separate:

```text
FIREBASE_PROJECT_ID
APP_ENVIRONMENT
FORM_INGESTION_SECRET
ZAP_CONFIRMATION_URL
ZAP_ASSIGNMENT_URL
ZAP_SLA_URL
ZAP_FOLLOW_UP_URL
ZAP_DIGEST_URL
ZAP_REQUESTER_STATUS_URL
ZAP_CALLBACK_SECRET
CLOUDINARY_CLOUD_NAME
CLOUDINARY_API_KEY
CLOUDINARY_API_SECRET
CLOUDINARY_UPLOAD_FOLDER
```

Apps Script receives only the ingestion function URL and the ingestion credential required for its adapter role. It does not need Zapier or Cloudinary secrets. Never commit secrets to Git or expose them through `VITE_` variables.

### 11.2 Apps Script form adapter

1. Receive the existing form's installable submit event.
2. Extract the stable external response ID and raw values.
3. Send a bounded, authenticated HTTPS request to `ingestFormSubmission`.
4. Record only minimal adapter execution information needed for troubleshooting.
5. Retry transient delivery failures without creating a second logical submission.
6. Route persistent adapter failures to a monitored error destination.

The Cloud Function—not Apps Script—owns validation, normalization, deduplication, Request ID allocation, routing, Firestore transactions, audit creation, and outbox creation.

### 11.3 Form ingestion Cloud Function

1. Authenticate the Apps Script caller.
2. Validate payload size, schema, environment, and external response ID.
3. Check `intakeSubmissions` for prior processing.
4. Validate and normalize the payload.
5. Begin a Firestore transaction.
6. Allocate the yearly Request ID.
7. Create intake, request, initial audit, and confirmation outbox records.
8. Commit once.
9. Return the existing Request ID for an idempotent replay.

Invalid submissions become `needs_review` without data loss. Migration calls use a separate source mode that suppresses confirmation, assignment, and current SLA notifications.

### 11.4 Outbox Cloud Functions

- A Firestore trigger processes newly created outbox events immediately.
- The function reads the destination mapping only in the trusted backend.
- Delivery uses the original stable event ID.
- Success records Sent and the sanitized provider result.
- Temporary failure schedules a retry using exponential backoff.
- A Cloud Scheduler retry function processes eligible Pending events in batches of 25.
- Stop after five attempts, mark Failed, and notify an Administrator.
- Use leases or transactional state transitions to prevent concurrent deliveries.
- Callback processing never regenerates the originating event.

### 11.5 Scheduled Cloud Functions

Cloud Scheduler invokes secured functions for:

- SLA checks every 15 minutes.
- Outbox retries every five minutes.
- Deferral review reminders daily.
- Weekly digest generation.
- Optional bounded operational exports after separate cost review.

Scheduled endpoints must authenticate scheduler calls, use bounded queries, and have deterministic idempotency keys.

### 11.6 SLA processor

- Query only active requests in relevant due windows.
- Exclude Solved, On Hold, Deferred, and unrelated historical requests.
- Transition On Track to Due Soon inside the 24-hour warning window.
- Transition active requests to Overdue at the adjusted deadline.
- Create each reminder once using deterministic deduplication.
- Apply `totalPausedMilliseconds` exactly once when calculating adjusted deadlines.

### 11.7 HTTPS/callable utility functions

- `zapierCallback`: validate callback secret, schema, event ID, and replay protection.
- `cloudinarySignature`: verify Firebase ID token, active team membership, permission, file type, and size.
- `cloudinaryDelete`: verify identity and permission before signing deletion.
- `manualOutboxRetry`: Administrator-only callable operation with audit history.

Return generic errors to callers and sanitized diagnostic details to backend monitoring.

### 11.8 Apps Script Sheet migration adapter

- Read the historical Sheet in bounded batches.
- Call the same secured ingestion endpoint with `source: sheet_migration`.
- Preserve source-row identifiers and raw values.
- Store checkpoints and reconcile source, imported, skipped, needs-review, and failed rows.
- Never implement a second request-creation path inside Apps Script.

---

## 12. Zapier integration contracts

Start with six application-to-Zapier webhooks. Use one shared secured Cloud Function callback endpoint.

| Destination | Trigger | Zap action |
| --- | --- | --- |
| Confirmation | Request created | Send requester confirmation with Request ID |
| Assignment | Assigned or reassigned | Notify new assignee and optionally previous assignee |
| SLA | Due soon, due, or deferral review | Send the appropriate reminder |
| Follow-up | Team member submits composer | Send formatted To/CC email |
| Digest | Weekly digest generated | Send summary to configured team recipients |
| Requester status | Request becomes Solved, Deferred, or On Hold | Send the requester a formatted status notification |

### 12.1 Requester status notification rules

The sixth integration uses `destination: requester_status` and supports:

- `request.solved`
- `request.deferred`
- `request.on_hold`

Each notification includes:

- Request ID.
- Original request summary.
- Current status.
- Relevant status reason appropriate for requester communication.
- Deferral review date when applicable.
- A team contact/reply instruction.
- No internal comments, private routing details, or requester-portal link.

Use a clear subject such as `REQ-2026-000142 is now On Hold`. Do not send this notification for ordinary field edits, migration, or reopening unless a future requirement explicitly adds those events. If a status transition is rolled back or retried, the original deterministic event ID prevents duplicate notification records.

### 12.2 Standard event envelope

```json
{
  "schemaVersion": 1,
  "eventId": "evt_01J...",
  "eventType": "request.follow_up_requested",
  "occurredAt": "2026-11-01T09:30:00.000Z",
  "environment": "production",
  "requestId": "firestore-document-id",
  "ticketNumber": "REQ-2026-000142",
  "data": {}
}
```

### 12.3 Follow-up payload

```json
{
  "to": ["requester@example.com"],
  "cc": [],
  "subject": "Follow-up: REQ-2026-000142",
  "textBody": "Plain-text fallback message",
  "htmlBody": "<p>Sanitized formatted message</p>",
  "requestSummary": {
    "requestType": "Workflow improvement",
    "systems": ["Example System"],
    "department": "Operations",
    "priority": "medium",
    "status": "wip"
  },
  "callbackUrl": "https://REGION-PROJECT.cloudfunctions.net/zapierCallback",
  "callbackTokenReference": "follow-up-event-id"
}
```

The callback secret must not appear in the request document or browser payload. Zapier and the Cloud Function must use the agreed protected callback-authentication mechanism.

### 12.4 Requester status payload additions

```json
{
  "to": ["requester@example.com"],
  "subject": "REQ-2026-000142 is now On Hold",
  "requestSummary": {
    "description": "Request summary",
    "status": "on_hold",
    "statusReason": "Awaiting requester clarification",
    "deferralReviewDate": null
  },
  "callbackUrl": "https://REGION-PROJECT.cloudfunctions.net/zapierCallback"
}
```

### 12.5 Callback payload

```json
{
  "callbackId": "zapier-generated-unique-id",
  "eventId": "evt_01J...",
  "status": "sent",
  "providerReference": "provider-message-or-zap-id",
  "occurredAt": "2026-11-01T09:31:00.000Z",
  "errorMessage": null
}
```

Callbacks are idempotent. Replaying a callback must not duplicate communications, audit entries, or outbound events.

### 12.6 Integration-loop prevention

- Every event has a stable source event ID.
- Callback processing never creates the same outbound event again.
- Zapier-originated updates include a source marker.
- Retries reuse the original event ID.
- Do not create generic outbound events for outbox status changes.

---

## 13. Cloudinary attachments

Google Docs remains the preferred location for detailed documentation. Attachments support small request artifacts only.

### 13.1 Limits and allowed files

- Maximum size: 5 MB per file, using 5 × 1024 × 1024 bytes.
- Allow a controlled list such as PDF, TXT, CSV, DOCX, XLSX, PNG, JPEG, and WebP.
- Do not allow executables, scripts, HTML, or SVG uploads.
- Validate extension, reported MIME type, and actual Cloudinary response metadata.
- Reject unsupported or oversized files before upload where possible and again after upload.

### 13.2 Signed upload flow

1. Member selects a file in the request.
2. Browser sends its Firebase ID token and upload metadata to the `cloudinarySignature` Cloud Function.
3. The Cloud Function verifies identity, active membership, permission, file type, and declared size.
4. The Cloud Function returns a short-lived signed upload configuration.
5. Browser uploads directly to Cloudinary.
6. Cloudinary response is validated.
7. Browser stores only attachment metadata in Firestore with the request mutation and audit record.
8. The attachment appears in the request timeline.

The Cloudinary API secret never reaches the browser.

### 13.3 Attachment metadata and deletion

Store the Cloudinary asset/public IDs, secure URL, resource type, format, original filename, bytes, uploader, and timestamp. Deletion requires permission and a Cloud Function-signed Cloudinary operation. A failed remote deletion must not be misrepresented as successful.

### 13.4 Cost safeguard

Cloudinary usage is separate from the Google Cloud bill. Its Free plan currently advertises 25 monthly credits; storage, transformations, and delivery can consume those credits. Do not assume unlimited attachments are free. Display attachment volume to Administrators, prefer Google Docs, and review Cloudinary usage monthly before accumulated storage or bandwidth requires a paid plan.

---

## 14. Application screens and interactions

### 14.1 Sign-in and access-denied

- Google sign-in button.
- Clear explanation that only pre-approved team accounts may enter.
- Separate states for unlisted, disabled, and configuration errors.
- No public registration link.

### 14.2 Application shell

- Requests.
- My Work.
- Projects-labelled view.
- Dashboard.
- Administration for Administrators.
- Signed-in user, role, timezone, and sign-out.

### 14.3 Requests list

Columns:

- Request ID.
- Description summary.
- Request type.
- Systems.
- Department.
- Priority.
- Status.
- Time requirement.
- Classification.
- Assignee.
- SLA state and adjusted due date.
- Last updated.

Features:

- Cursor pagination.
- Combined filters.
- Saved filter state in URL parameters.
- Sort controls with corresponding indexed queries.
- Refresh action.
- Empty, loading, error, and no-more-results states.
- Duration and SLA represented by separate badges and text, never color alone.

### 14.4 My Work

A prefiltered view of requests assigned to the signed-in user, grouped by active, paused, and overdue states. It uses bounded indexed queries.

### 14.5 Projects view

A filtered request view where `classification == project`. It is not a separate project-management system.

### 14.6 Request detail

Sections:

1. Summary and requester details.
2. Original request fields.
3. Assignment and routing explanation.
4. Workflow actions and status reason.
5. SLA and pause history.
6. Follow-up composer and communication history.
7. Automation and solved documentation.
8. Cloudinary attachments and Google Docs link.
9. Internal comments.
10. Append-only audit timeline.

Actions:

- Assign to me.
- Assign/Reassign.
- Start WIP.
- Place On Hold.
- Defer.
- Resume.
- Mark Solved.
- Reopen.
- Flag Needs Clarification or Needs Rework.
- Send follow-up.
- Upload attachment.

Disable actions that are invalid for the current state and enforce the same rules server-side.

### 14.7 Follow-up composer

- To prefilled from requester email.
- Optional validated CC list.
- Subject prefilled with Request ID.
- Required message text.
- Optional request summary.
- HTML and plain-text preview.
- Send confirmation.
- Queued, Sent, and Failed history.
- Administrator/manual retry for failed delivery.

Sanitize generated HTML and preserve a plain-text alternative.

### 14.8 Solved documentation dialog

- Software checkboxes.
- Dynamic Other name inputs.
- Per-software link list.
- Link labels and optional link types.
- Required Google Docs URL.
- Process owner.
- Access confirmation.
- Save Draft and Solve Request actions.
- Field-specific errors.

### 14.9 Administration

- Users and roles.
- Routing rules.
- Fallback triage owner.
- SLA reminder configuration.
- Zapier destination health, without exposing secret URLs.
- Failed outbox events and manual retry.
- Intake records needing review.
- Migration batches.
- Usage and cost-review panel using manually entered provider totals where APIs are unavailable.

### 14.10 Accessibility and responsiveness

- Full keyboard operation.
- Visible focus indicators.
- Semantic tables/forms and accessible dialog focus management.
- Text labels in addition to red/yellow/green and blue/orange colors.
- Responsive desktop and tablet layouts; core request updates must remain usable on smaller screens.
- No critical automated accessibility violations in the final acceptance run.

---

## 15. Analytics and reporting

### 15.1 MVP dashboard metrics

- Open requests by status.
- On Track, Due Soon, Overdue, and Paused counts.
- Completed on time versus completed late.
- SLA compliance for the selected period.
- Average and median elapsed handling time.
- Requests by priority and classification.
- Requests by system, department, and request type.
- Workload by assignee.
- Reopen, clarification, and rework counts.
- Solved requests with complete documentation.
- Software usage distribution.

### 15.2 Metric definitions

```text
On-time completion = solvedAt ≤ adjusted slaDueAt
SLA compliance = on-time solved requests ÷ solved requests with an SLA
Open overdue = active status and current time > adjusted slaDueAt
Paused = on_hold or deferred
Elapsed handling time = solvedAt − submittedAt − accumulated paused time
```

Use average and median where practical. Do not mix paused and active requests in overdue counts.

### 15.3 Query strategy

- Require a reporting date range.
- Use Firestore aggregation queries where suitable.
- Query bounded status/date subsets.
- Do not download the entire six-year history into the browser.
- Introduce `metricsDaily` only if measured dashboard reads justify it.
- Cache dashboard results for at least five minutes unless a user explicitly refreshes.
- CSV exports must use the same filters and remain bounded; large exports move to an Apps Script background export.

---

## 16. Historical Google Sheets migration

### 16.1 Principles

- Preserve original timestamps and raw source values.
- Never invent completion dates, documentation, or SLA outcomes.
- Historical rows missing modern required fields are marked for review.
- Migration is repeatable and idempotent using a stable source-row key.
- Production cutover occurs only after a successful dry run and reconciliation.

### 16.2 Migration workflow

1. Profile the six-year Sheet: row counts, columns, blank values, formats, duplicates, and date ranges.
2. Create a field-mapping report.
3. Run a dry run into a report, not the production requests collection.
4. Resolve mapping and timezone issues.
5. Import a small sample into staging.
6. Validate Request IDs, classifications, statuses, requester emails, and historical timestamps.
7. Import in bounded batches with checkpoints.
8. Re-run failed rows without duplicating successful rows.
9. Reconcile source, imported, skipped, needs-review, and failed counts.
10. Freeze manual Sheet editing and make the application the operational source of truth.

### 16.3 Historical status policy

- Map only defensible source values to canonical statuses.
- Do not force old rows into Solved solely to satisfy modern documentation validation.
- Store legacy completion state separately if necessary.
- Flag Solved historical records lacking documentation as Documentation Missing.
- Do not send confirmation, assignment, or SLA emails for migrated historical records.

---

## 17. Billing review and cost controls

### 17.1 Workload assumptions (We won't migrate the sheet data)

| Item | Planning assumption |
| --- | --- |
| Team | 9–14 users |
| New intake | Approximately 400 requests/month |
| Historical intake | Approximately 4679 requests over six years if volume was similar |
| List page | 25 documents |
| Usage pattern | Bounded pages, limited detail listeners, cached repeated queries |
| Attachments | Cloudinary, optional, maximum 10 MB/file |
| Backend | Request-driven Cloud Functions with scale-to-zero |
| Apps Script | Form and Sheets adapters only |
| SLA model | Calendar days, scheduled bounded checks |

### 17.2 Expected monthly Google Cloud profile

The following are engineering budgets, not guaranteed bills:

| Service | Usage control | Expected cost behavior |
| --- | --- | --- |
| Firebase Authentication | 14 Google users | Negligible at this scale |
| Firestore reads | Target below 40,000/month and below 1000 on ordinary days | Expected to remain within or near no-cost allowances with disciplined queries |
| Firestore writes | Expected tens of thousands/month, not per day | Expected to remain well below daily no-cost allowances |
| Firestore storage | Review before 0.8 GiB, including indexes | Low; historical growth is the main factor |
| Firebase Hosting | Small compressed bundle, long-lived browser cache | Low for 14 users |
| Cloud Functions / Cloud Run | Short executions, minimum instances zero, bounded batches | Low at 400 monthly requests and modest schedules; monitor actual invocations and compute |
| Cloud Scheduler | A small number of jobs for retries, SLA, reviews, and digest | Usually a minor cost driver |
| Cloud Build | Deploy only when backend artifacts change | Usually low; avoid unnecessary repeated deployments |
| Artifact Registry | Retain only required deployment artifacts and remove obsolete images | Usually low, but storage must be reviewed |
| Secret Manager | Small bounded secret set | Usually minor |
| Logging and Monitoring | Structured errors and essential operational logs | Control verbosity and retention |
| Cloud Storage | Not used in the MVP | Zero deployed usage |

**Expected normal Google Cloud spend:** approximately USD 0–10/month.
**Operational ceiling:** investigate before USD 10 and take corrective action before USD 15.
**Not a guarantee:** Blaze has no universal hard spending cap, and budget alerts do not stop usage.

Firestore no-cost quotas are daily for key operations, not a single monthly pool. Function free allowances and deployment-related storage do not eliminate the need to review actual regional usage.

### 17.3 Read-budget example

A bounded usage model might include:

```text
14 users × 22 days × 10 list pages/day × 25 documents = 77,000 reads/month
14 users × 22 days × 8 request details/day × 18 documents = 44,352 reads/month
Additional dashboard, listener, cache-miss, administration, and retry overhead = controlled separately
```

The raw example remains small, but unbounded listeners or repeated historical queries can multiply it rapidly. Measure actual reads in staging and production rather than relying only on estimates.

### 17.4 Mandatory cost controls

1. Every large list query has `limit()`.
2. Cursor pagination only; no offset.
3. No whole-collection listeners.
4. No dashboard that downloads all historical requests.
5. Cache repeated queries and suppress unnecessary focus refetching.
6. Keep only required indexes.
7. Use a single-region default Firestore Standard database.
8. Keep Cloud Functions request-driven with minimum instances zero.
9. Use bounded function timeouts, memory, batches, and retries.
10. Run scheduled functions only at the agreed intervals and against bounded queries.
11. Deploy backend functions only when their source changes; clean obsolete deployment artifacts according to a documented retention policy.
12. Keep logs purposeful and avoid request/response payload logging that increases cost and exposes sensitive data.
13. Keep the production frontend bundle compressed and cache static assets.
14. Restrict data access to active users to prevent unauthorized consumption.
15. Set billing alerts at USD 5, USD 10, and USD 15.
16. Assign a named billing owner who reviews usage weekly during the first two months and monthly thereafter.
17. Investigate Firestore storage when it reaches 0.8 GiB.
18. Do not enable paid backup/PITR or Cloud Storage without revising the budget.
19. Keep development/testing primarily in emulators; use separate staging resources only when required.

### 17.5 Third-party costs

- **Cloudinary:** separate from Google Cloud. The Free plan currently advertises 25 monthly credits and three account users. Five MB files can create cumulative storage and delivery usage; 200 maximum-size attachments would add about  GB in one month before existing storage or delivery is considered. Prefer Google Docs and monitor actual credit use.
- **Zapier:** task usage and plan charges are separate. Six webhooks do not necessarily mean six times the cost; executed Zap tasks and enabled features determine the plan requirement.
- **Google Workspace/email:** account and provider limits are separate.
- **Domain:** optional and separate.
- **Development/maintenance:** not included in infrastructure estimates.

### 17.6 Cost-incident runbook

If actual or forecast spend exceeds USD 10:

1. Check Firestore reads, writes, storage, and Hosting transfer by day.
2. Check Cloud Functions/Run invocations, execution duration, memory, egress, and minimum-instance configuration.
3. Check Cloud Scheduler frequency, Cloud Build minutes, Artifact Registry storage, and log ingestion.
4. Identify unbounded queries, listener-heavy screens, refresh loops, retry storms, and migration jobs.
5. Pause nonessential dashboards, historical exports, and noncritical schedules without disabling security controls.
6. Reduce polling/refetch behavior and tighten query and function batch limits.
7. Review Cloudinary and Zapier separately rather than attributing their charges to Google Cloud.
8. Apply a fix and document measured before/after usage.

Do not respond to a cost alert by weakening authentication or Security Rules.

### 17.7 Pricing verification

Pricing and quotas can change. Verify before production and during quarterly cost reviews using the official pages:

- https://firebase.google.com/pricing
- https://cloud.google.com/firestore/pricing
- https://cloud.google.com/functions/pricing
- https://cloud.google.com/run/pricing
- https://cloud.google.com/scheduler/pricing
- https://cloud.google.com/build/pricing
- https://cloud.google.com/artifact-registry/pricing
- https://cloud.google.com/secret-manager/pricing
- https://developers.google.com/apps-script/guides/services/quotas
- https://cloudinary.com/pricing
- https://zapier.com/pricing

---

## 18. Phased Cursor development guide

### Phase 0 — Bootstrap, contracts, and quality tooling

**Implementation**

- Create the monorepo and React/Vite/TypeScript application.
- Enable strict TypeScript and Tailwind CSS.
- Add shared contracts and pure domain modules.
- Configure linting, formatting, Vitest, React Testing Library, Playwright, and Firebase emulators.
- Add Firebase Hosting configuration, Firestore Rules, and index files.
- Add environment validation and `.env.example` files with placeholders only.
- Configure local/ordinary CI quality checks without Cloud Build.
- Add ADRs for the no-functions architecture and cost constraints.

**Success gate**

- A clean checkout installs and builds successfully.
- All required quality scripts execute in CI.
- TypeScript strict checks pass.
- No secret is committed.
- The TypeScript functions package builds successfully, and no always-on backend or minimum-instance configuration exists.
- Architecture Decision Records explain the Cloud Functions trust boundary and the limited Apps Script adapter role.

### Phase 1 — Design system and application shell

**Implementation**

- Build responsive shell, navigation, typography, buttons, forms, tables, dialogs, badges, alerts, skeletons, and empty/error states.
- Add Requests, My Work, Projects, Dashboard, and Administration routes with placeholders.
- Add accessible status, priority, classification, and SLA badges.
- Implement keyboard focus and dialog management.

**Success gate**

- Navigation works on desktop, tablet, and a narrow mobile viewport.
- All interactive controls have accessible names and visible focus.
- Color is never the only indicator of priority, classification, or SLA.
- Component tests cover critical states.
- No placeholder control appears functional without an implemented action.

### Phase 2 — Authentication and user administration

**Implementation**

- Configure Google-only Firebase Authentication.
- Implement the users collection and invitation flow.
- Add Admin, Member, and Viewer roles.
- Implement Invited, Active, and Disabled states.
- Link Auth UID on first valid login.
- Build route guards, backend Rules helpers, and administrator user management.
- Prevent removal of the final active Administrator.

**Success gate**

Automated tests prove:

- Invited Google user signs in successfully.
- Unlisted Google user is denied and signed out.
- Disabled user is denied.
- Viewer cannot mutate data.
- Only Administrators manage users.
- Final active Administrator cannot be disabled or demoted.
- Direct Firestore access cannot bypass authorization.
- No alternative sign-in method is enabled.

### Phase 3 — Domain rules, Firestore schema, and Security Rules

**Implementation**

- Implement shared validation for requests, assignments, documentation, communications, attachments, and outbox events.
- Implement pure priority, classification, SLA, transition, and routing-precedence functions.
- Create all required collections and subcollections.
- Add deny-by-default Security Rules.
- Add mutation integrity checks using atomic writes and `getAfter()` where applicable.
- Seed emulator fixtures for all roles and request states.

**Success gate**

Boundary tests pass exactly:

| Input | Expected |
| --- | --- |
| 0, negative, fractional, 91 days | Rejected |
| 1 and 21 days | Very Short |
| 22 and 29 days | Short-term |
| 30 and 90 days | Project |
| Missing/invalid priority | Medium |
| Independent classification edit | Rejected |
| Browser Request ID allocation | Rejected |
| Browser outbox Sent update | Rejected |
| Audit update/delete | Rejected |

All Rules tests pass in the emulator, including malicious direct-write cases.

### Phase 4 — Apps Script adapter and Cloud Functions ingestion

**Implementation**

- Create the TypeScript Apps Script adapter and clasp deployment workflow.
- Create the Cloud Functions TypeScript package and emulator integration.
- Implement Script Properties and function-secret validation.
- Secure the ingestion HTTPS endpoint and validate payload size/schema.
- Implement the existing form's installable trigger and authenticated adapter request.
- Implement raw intake retention, field mapping, idempotency, Request ID transactions, routing, initial audit, and confirmation outbox creation in the ingestion function.
- Add migration source semantics that suppress historical notifications.
- Add a needs-review path for invalid submissions.

**Success gate**

- Replaying one external response 10 times creates one request.
- Concurrent intake tests produce unique Request IDs.
- Every form field maps correctly.
- UTC timestamps and WAT/EAT display fixtures match.
- Invalid time requirements become Needs Review without data loss.
- Zapier unavailability does not roll back request creation.
- Migration and duplicate intake do not send confirmations or current SLA notifications.
- Apps Script contains no Zapier, Cloudinary, or Firestore administrative credentials.
- Ingestion secrets are absent from Git and browser code.
- Unauthenticated ingestion calls are rejected.

### Phase 5 — Request list, detail, pagination, and cache

**Implementation**

- Build the request repository using bounded Firestore queries.
- Add 25-item cursor pages and composite indexes.
- Implement filters, URL state, exact Request ID/email lookup, refresh, and sorting.
- Add TanStack Query cache and mutation invalidation.
- Limit real-time listening to the open request detail.
- Build the complete request-detail layout.

**Success gate**

- No list query lacks a limit.
- No offset pagination exists.
- Next/previous pages work without duplicates or skipped records under stable sorting.
- Filters use indexed server queries where possible.
- The app never downloads full history for ordinary navigation.
- List listeners are absent; detail listeners are removed on unmount.
- Cache tests demonstrate deduplication and correct invalidation.
- Viewer mode is read-only in both UI and Rules.

### Phase 6 — Assignment and automatic routing

**Implementation**

- Add Assign to Me, Assign, and Reassign.
- Validate eligible assignees and reassignment reasons.
- Implement version-based concurrency protection.
- Add specific rules, keyword rules, form fallback, and triage fallback.
- Set manual assignment locks.
- Create assignment audit and outbox events atomically.
- Build routing-rule administration.

**Success gate**

A test matrix proves:

```text
Manual > specific rule > keyword rule > valid form assignee > fallback
```

Also verify:

- Members can self-assign and reassign.
- Viewers cannot assign.
- Disabled users and Viewers cannot be assigned.
- Automatic processing never overrides manual assignment.
- Simultaneous edits cannot silently overwrite one another.
- Each successful assignment creates exactly one audit and one outbound event.
- Assignment source and matched rule are visible.

### Phase 7 — Workflow and SLA lifecycle

**Implementation**

- Implement every allowed status transition.
- Add On Hold reason, Deferred reason/review date, and Reopen reason.
- Implement pause accumulation and due-date adjustment.
- Add Solved and Reopened timestamps.
- Build the audit timeline.
- Add deterministic SLA state derivation.

**Success gate**

Controlled-time tests prove:

- Invalid transitions are rejected.
- On Hold resumes to the previous active status.
- Deferred resumes to Scoping and retains its review date history.
- Paused time extends the deadline exactly once.
- Repeated resume processing cannot extend the deadline twice.
- Paused requests do not appear active-overdue.
- Solved stops reminders and records on-time/late state correctly.
- Reopen returns to WIP and retains documentation.
- Every transition captures actor, timestamp, old/new status, and required reason.

### Phase 8 — Cloud Functions webhook outbox and Zapier callbacks

**Implementation**

- Create the six Zapier destinations and shared event envelope.
- Implement atomic outbox creation with request mutations.
- Build the Firestore-triggered delivery function with leases and idempotency.
- Build the five-minute Cloud Scheduler retry function with 25-event batches.
- Add exponential retry, five-attempt maximum, permanent failure, and Administrator retry.
- Build the authenticated callback function and inbox deduplication.
- Add requester-status notifications for Solved, Deferred, and On Hold.
- Add integration health to Administration.

**Success gate**

- Zapier URLs are absent from the browser bundle.
- A simulated Zapier outage does not block request operations.
- Temporary failures retry using the original event ID.
- Concurrent function execution cannot deliver the same event twice.
- Retry or callback replay creates no duplicate communication or audit record.
- Permanent failures are visible and retryable.
- All six payload contracts pass schema tests.
- Solved, Deferred, and On Hold create the correct requester notification; Scoping, WIP, reopening, and migration do not.
- Requester notifications contain no internal comments or routing details.
- Callbacks without valid authentication are rejected.
- No integration loop is produced by callback processing.

### Phase 9 — Confirmation, assignment, and follow-up email

**Implementation**

- Build accessible confirmation and assignment templates.
- Build the follow-up composer with To, CC, subject, message, summary option, and preview.
- Generate sanitized HTML and plain-text alternatives.
- Store communication records and provider outcomes.
- Add failed-send retry.

**Success gate**

- Confirmation includes the correct Request ID and request summary.
- Assignment notifications reach the correct new assignee.
- Follow-up To defaults to the requester and CC validation works.
- Request ID, subject, message, and formatting survive the complete test workflow.
- Unsafe HTML is sanitized.
- A Zapier success is displayed as Sent, not guaranteed Delivered.
- Failed sends remain visible with a sanitized error.

### Phase 10 — Solved documentation and Cloudinary attachments

**Implementation**

- Build documentation drafts and the Solved dialog.
- Implement software, Other, links, Google Docs, process owner, and access confirmation.
- Enforce completion in shared validation and Security Rules.
- Build the Cloudinary signing Cloud Function with Firebase ID-token verification.
- Implement direct signed upload, metadata persistence, type/size checks, and authorized deletion.

**Success gate**

Solving fails independently for each missing requirement:

- No software.
- Other without a name.
- Selected software without a link.
- Link without label or valid URL.
- Missing Google Docs link.
- Missing access confirmation.

Also verify:

- Fully documented requests can be Solved.
- Direct Firestore bypass attempts fail.
- Reopening retains documentation.
- Files over 10 MB and forbidden types are rejected.
- Cloudinary secrets never appear in the browser.
- Upload metadata is persisted without binary data in Firestore.

### Phase 11 — SLA reminders, deferral reviews, and weekly digest

**Implementation**

- Add the 15-minute Cloud Scheduler and bounded SLA Cloud Function.
- Add a scheduled Cloud Function for daily deferral review checks.
- Add a scheduled Cloud Function for weekly digest generation.
- Use deterministic reminder deduplication keys.
- Add in-app notifications where useful.
- Add scheduler execution monitoring and administrator error visibility.

**Success gate**

Using frozen test time:

- Due-soon notification fires once at the configured boundary.
- Due notification fires once.
- On Hold and Deferred requests receive no ordinary SLA reminders.
- Resumed requests use the adjusted deadline.
- Deferred review reminders fire on the correct date.
- Weekly digest includes the current Scoping snapshot and only requests Solved in the reporting period.
- Repeated scheduled runs do not duplicate notifications.
- Jobs stay within bounded execution batches and do not scan full history.

### Phase 12 — Dashboard, analytics, and exports

**Implementation**

- Build the filtered dashboard.
- Add bounded aggregation queries and five-minute dashboard caching.
- Implement metric definitions from Section 15.
- Add CSV export with active filters.
- Add documentation-completeness and software-usage reports.

**Success gate**

- Dashboard results exactly match a known fixture dataset.
- Paused requests are excluded from active-overdue metrics.
- Average and median calculations use the defined paused-time adjustment.
- No dashboard query downloads full history.
- CSV output matches the active filter and fixture.
- Empty and partial-data states do not produce misleading percentages.
- Repeated dashboard visits demonstrate cache use rather than unnecessary refetching.

### Phase 13 — Historical migration and cutover rehearsal

**Implementation**

- Build Sheet profiling, mapping, dry-run, checkpoint, retry, and reconciliation tooling.
- Add legacy status mapping and needs-review outcomes.
- Suppress all historical notifications.
- Import staging samples and then bounded batches.
- Build migration reports for Administrators.

**Success gate**

- Dry run reports all source rows and mapping problems.
- Re-running a batch creates no duplicates.
- Source, imported, skipped, needs-review, and failed counts reconcile exactly.
- Original timestamps and raw values remain traceable.
- Missing historical documentation is flagged, not fabricated.
- No historical email or current SLA reminder is generated.
- A complete staging cutover rehearsal passes before production migration.

### Phase 14 — Production hardening and launch

**Implementation**

- Review every Security Rule and deployed index.
- Run accessibility, responsive, integration, concurrency, failure-recovery, and cost-control tests.
- Verify Firestore usage against the read/write budgets.
- Test Cloud Functions execution logs, concurrency controls, retries, and failed-job recovery; test Apps Script adapter delivery and failure handling.
- Test bounded backup/export and restoration procedures.
- Set billing alerts at USD 5, USD 10, and USD 15.
- Verify Cloudinary and Zapier usage dashboards and ownership.
- Prepare user, administrator, deployment, rollback, and incident guides.
- Deploy Hosting, Firestore Rules, indexes, Cloud Functions, Cloud Scheduler jobs, and the Apps Script adapter using their documented environment-specific workflows.
- Execute production smoke tests without sending unintended external emails.

**Final release gate**

- CI passes from a clean checkout.
- No critical/high security defects remain.
- No severity-one or severity-two functional defects remain.
- No critical accessibility violations remain in the agreed test suite.
- Complete intake-to-Solved flow passes in staging.
- Unlisted and disabled users remain blocked after deployment.
- Zapier outage/recovery and duplicate-callback tests pass.
- Cloud Functions and scheduled jobs complete within bounded test runs, and Apps Script adapter executions remain within quota.
- Only the specified request-driven Cloud Functions/Run, Scheduler, deployment, and secret resources exist; minimum instances are zero and no Cloud Storage or always-on backend is deployed.
- Firestore queries remain bounded under a production-like dataset.
- WAT and EAT display tests pass.
- Billing alerts are active and assigned to a named owner.
- Historical migration reconciles.
- Rollback and service-recovery procedures have been rehearsed.
- At least one Administrator and one Member complete hands-on acceptance.

---

## 19. Test strategy

### 19.1 Unit tests

Cover pure domain logic exhaustively:

- Priority normalization.
- Every classification boundary.
- SLA due calculations.
- Pause/resume calculations across days and months.
- Status transition matrix.
- Routing precedence and keyword matching.
- Documentation validation.
- Attachment size/type validation.
- CSV and metric calculations.
- UTC/WAT/EAT formatting.

### 19.2 Firestore Rules tests

For every collection, test:

- Unauthenticated access.
- Each role.
- Invited and Disabled users.
- Valid and invalid field types.
- Immutable and append-only fields.
- Version and timestamp integrity.
- Atomic audit/outbox requirements.
- Direct attempts to bypass Solved validation.
- Outbox and intake administrative restrictions.

### 19.3 Integration tests

- Form event to request creation.
- Duplicate form delivery.
- Request mutation to audit/outbox.
- Outbox retry and permanent failure.
- Zapier callback and replay.
- Follow-up composition to provider result.
- Signed Cloudinary authorization and metadata persistence.
- Scheduler deduplication.
- Migration checkpoint and resume.

### 19.4 End-to-end critical paths

1. Administrator invites Member; Member signs in with Google.
2. Form submission appears with correct Request ID, classification, SLA, and confirmation event.
3. Member self-assigns, starts WIP, and receives the expected audit history.
4. Member reassigns; new assignee sees the request in My Work.
5. Request moves On Hold and resumes with the correct adjusted SLA.
6. Follow-up email is composed, sent, and recorded.
7. Documentation is drafted, completed, and required for Solved.
8. Request is Solved, reported correctly, and Reopened without losing history.
9. Viewer can read but cannot perform any mutation.
10. Disabled user loses access.

### 19.5 Cost-regression tests

Automated static and integration checks should fail when:

- A request-list query lacks a limit.
- Offset pagination appears.
- A whole-collection listener is introduced.
- Dashboard code fetches unbounded historical documents.
- Always-on functions, nonzero minimum instances, unbounded retries, or an unapproved additional backend service are introduced.
- Secret-like values appear in frontend environment files.
- Zapier or Cloudinary secrets are referenced through `VITE_` variables.

---

## 20. Deployment and operations

### 20.1 Environments

Use:

- Local Firebase emulators for routine development.
- A staging Firebase project and staging Apps Script/Zapier/Cloudinary resources for integrated acceptance.
- Production only after the final release gate.

Never point staging at production Zapier email workflows without explicit recipient controls. Never use production requester data in local development.

### 20.2 Deployment outputs

- React static build → Firebase Hosting.
- Firestore Rules and indexes → Firebase deployment tooling.
- Cloud Functions TypeScript build → Firebase Cloud Functions using the standard deployment pipeline.
- Cloud Scheduler jobs → environment-specific scheduled targets.
- Apps Script TypeScript build → Apps Script through clasp for the form and Sheets adapters only.
- Zapier workflows → configured manually with versioned payload documentation.
- Cloudinary upload configuration → environment-specific signed settings.

Use local/ordinary CI for quality checks. Standard Cloud Build and Artifact Registry usage is permitted only as part of Cloud Functions deployment and must remain within the cost-monitoring policy.

### 20.3 Monitoring

Review:

- Cloud Functions invocations, errors, duration, concurrency, and retry behavior.
- Cloud Scheduler execution results.
- Cloud Build usage and Artifact Registry storage.
- Apps Script adapter failures and execution duration.
- Outbox Pending age and Failed count.
- Intake Needs Review count.
- Scheduler deduplication and skipped runs.
- Firestore daily reads/writes and storage.
- Hosting transfer.
- Cloudinary credit usage.
- Zapier task usage and failed Zaps.
- Billing actual and forecast amounts.

### 20.4 Backup and recovery

Because paid Firestore backup/PITR is excluded from the MVP:

- Maintain bounded, scheduled exports appropriate to dataset size.
- Store exports separately, such as a controlled Google Drive location.
- Protect exported requester and internal operational data.
- Test restoration into staging.
- Document that this approach does not provide the same recovery guarantees as managed PITR.
- Revisit the budget if stronger recovery objectives become mandatory.

### 20.5 Incident priorities

- **Severity 1:** unauthorized data access, widespread data loss, or uncontrolled external communications.
- **Severity 2:** intake unavailable, request mutations failing, or all notifications stopped.
- **Severity 3:** individual integration failures, delayed reminders, or reporting discrepancies.

Security incidents take priority over cost reduction and feature delivery.

---

## 21. Definition of Done

A feature is done only when:

1. Its UI, domain behavior, Security Rules, and integrations are implemented as applicable.
2. Loading, empty, error, permission, and retry states are covered.
3. Validation runs in the client for usability and in trusted enforcement paths for security.
4. Audit and outbox behavior is correct.
5. Unit and relevant integration/Rules tests pass.
6. Keyboard and responsive behavior is verified.
7. Firestore access remains bounded and cache behavior is intentional.
8. No secret or privileged operation moved into the browser.
9. Documentation and tests were updated.
10. Its phase success gate has objective passing evidence.

The project is not considered complete merely because the production build compiles or all screens are visible.

---

## 22. Cursor master implementation prompt

Use the following prompt at the beginning of implementation, then provide one phase at a time:

```text
You are building the Automation Request Tracker defined in
Request_Tracker_Cursor_Build_Pack_v2.md. Treat that document as the authoritative
product and architecture baseline.

Work only on the phase I specify. First inspect the repository and summarize:
(1) requirements, (2) existing implementation, (3) files to change, and
(4) tests/checks you will run. Then implement the smallest complete vertical
slice for that phase.

Use React, Vite, strict TypeScript, Tailwind CSS, Firebase Authentication,
Firestore, Firebase Cloud Functions, Firebase Hosting, Cloud Scheduler,
Google Apps Script, Zapier, and Cloudinary as specified. Cloud Functions own
all trusted application backend behavior. Apps Script is limited to the
existing Google Form trigger and bounded Google Sheets migration/export
adapters. Do not introduce an always-on backend or nonzero minimum instances.

All Firestore lists must use bounded cursor pagination. Avoid whole-collection
listeners and unbounded dashboard queries. Keep Zapier, Cloudinary, service
account, and callback secrets out of browser code. Enforce authorization with
Firestore Security Rules, not only React guards.

Preserve the canonical statuses scoping, wip, on_hold, deferred, and solved.
Classification is derived only from timeRequirementDays. Members can
self-assign and reassign, and manual assignment cannot be overwritten by
routing. Solved requires complete software, implementation-link, and Google
Docs documentation.

Implement six Zapier destinations: confirmation, assignment, SLA, follow-up,
weekly digest, and requester status. The sixth notifies the requester when a
request becomes solved, deferred, or on_hold and must not expose internal
comments or routing details.

For each mutation, implement the required validation, concurrency behavior,
audit event, and outbox event. Use deterministic idempotency for intake,
webhooks, callbacks, schedules, and migration.

After implementation, run formatting, lint, strict typecheck, unit tests,
Rules tests, integration tests, relevant end-to-end tests, and production
build. Compare results against the current phase success gate. Report exact
pass/fail evidence and any deviations. Do not proceed to another phase until
all required checks pass. Never weaken tests, security, validation, or cost
controls to obtain a passing result.
```

---

## 23. Final implementation checklist

Before telling Cursor to begin, confirm that the following operational resources are available:

- Firebase project and selected Firestore region.
- Google sign-in configuration.
- Initial Administrator email.
- Existing Google Form and permission to add an installable trigger.
- Dedicated Workspace account for Apps Script.
- Secured Cloud Functions service identity and deployment permissions.
- Apps Script ingestion endpoint URL and credential, stored securely.
- Six Zapier webhook destinations and a callback-secret process, including requester Solved/Deferred/On Hold notifications.
- Cloudinary cloud and API credentials for signed uploads.
- Staging recipients that prevent accidental emails to real requesters.
- Historical Google Sheet and a read-only migration copy.
- Billing owner and alert recipients.
- WAT/EAT user timezone conventions.

Once these resources are available, begin with Phase 0 and proceed only through passing quality gates.