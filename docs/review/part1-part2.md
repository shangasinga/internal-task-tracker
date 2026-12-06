# Repository review — parts 1 and 2

Static code review, December 2026. Nothing here was measured against the live GCP project.
Status column: **open**, **fixed (batch A/C)**, or **decision** (needs product input).

## Part 1 — Backend and cloud (functions, rules, indexes, Apps Script)

### Well built
- Scale-to-zero everywhere, global `maxInstances: 20`, status page capped at 5, 256 MiB memory on most functions.
- Form intake is idempotent (`intakeSubmissions/{sourceResponseId}` re-checked inside the transaction); ticket counter allocated in the same transaction.
- Transactional outbox for Zapier: lease, exponential backoff, dead-letter, dedupe keys for reminders; Zapier URLs only in Cloud Functions.
- Dashboard counters: trigger increments plus a nightly absolute recount that corrects drift; recounts use `select()`.
- Public status link: 128-bit random token, field allowlist, owner first name only, `noindex`; clients cannot create requests or edit `statusToken`.
- Append-only audit collections, size limits on comments and time logs, admin check on the recount endpoint.
- Apps Script alerts the team even when ingestion fails, retries, and reads full paragraph answers.
- Tests gate both hosting and functions deploys; rules have emulator tests.

### Can break
| # | Sev | Issue | Where | Status |
|---|---|---|---|---|
| 1 | High | Nightly `backfillRequestIndex()` loads every full request (descriptions, up to 500 keywords) into 256 MiB / 180 s, then three more full scans. Fails at a few thousand requests. | `functions/src/requestIndex.ts`, `dashboardMetrics.ts` | fixed (batch B): one paged pass, selected fields only |
| 2 | High | 32 of 69 composite indexes include `searchKeywords` (≤500 values) → ~16k index entries per request; Firestore rejects writes over 40k. One more filter dimension doubles it. | `firestore.indexes.json` | fixed (batch C) |
| 3 | Med | Outbox event left in `sending` after a crash is never retried (retry query only takes `pending`/`failed`). | `outbox.ts`, `scheduler.ts` | fixed (batch A) |
| 4 | Med | `ZAP_CALLBACK_SECRET` and Cloudinary secret read from plain env, not bound with `defineSecret`; `secrets:set` never reaches the function. | `shared/secrets.ts`, `callbacks.ts`, `cloudinary.ts` | fixed (batch C) |
| 5 | Med | SLA reminders and weekly digest query raw `status` (`scoping`/`wip`), missing legacy spellings; 2,000 scan cap silently drops the rest. | `slaJobs.ts` | fixed (batch A) |
| 6 | Low | Callback writes `webhookInbox`, rules expose `callbackInbox` → admins cannot read callback records. | `callbacks.ts`, `firestore.rules` | fixed (batch A) |
| 7 | Low | Zapier `fetch` has no timeout. | `outbox.ts` | fixed (batch A) |

### Security gaps with cost impact
| # | Sev | Issue | Status |
|---|---|---|---|
| 8 | High | `@sunking.com` enforced only in the login page, not in rules. Any account can read users, pre-enrolled users, org settings; with `requirePreEnrollment=false` it can self-create a viewer and read every request. | fixed (batch C) — allowed domains `sunking.com`, `greenlightplanet.com`, Google sign-in, verified email |
| 9 | Med | Any member can create outbox events with arbitrary payload and destination → Zapier emails / task spend. | fixed (batch C) |
| 10 | Med | Members can overwrite `metrics/app` and `metrics/categories`, which the backend also writes. | fixed (batch C) |
| 11 | Low | Cloudinary signature covers folder + timestamp only; size/type checks advisory; any member can delete any file. | open |

### Cost drivers
| Driver | Fix | Status |
|---|---|---|
| SLA job every 15 min reads every open request (+1 read per overdue request per run) | Query `statusKey` + `slaDueAt` window | fixed (batch A) |
| Nightly 4 full scans (+ on-demand recount) | `select()` in backfill, single scan | fixed (batch B) |
| Keyword index storage (~16k entries/request) | Fewer indexes, fewer keywords | fixed (batch C) |
| Every request save runs 4 function invocations | Merge the two triggers | open |
| Outbox, raw payloads, audit events never expire | Firestore TTL on sent outbox events | open |

### UX / productivity (backend side)
- Routing rules never applied at intake (empty arrays); fallback owner only set in the seed script.
- Requests flagged for review send no confirmation through the system.
- Failed / dead Zapier events are invisible to admins.
- Overdue dashboard count refreshes only nightly.
- Weekly digest lists IDs only (max 50).

## Part 2 — Frontend data layer (`src/lib`, `src/hooks`, `packages`)

### Well built
- Request list: 25-per-page cursor paging on backend-normalised fields, `limit(n+1)` for `hasMore`.
- Totals via `getCountFromServer`.
- TanStack Query caching (60 s pages, 10 min users), cached Previous, cursor-expiry recovery.
- No live listeners on request lists; only the signed-in profile is live.
- Search: first term in Firestore, remaining terms filtered in the browser.
- Similar solved requests: one query, max 15 reads.
- Bulk actions report updated / skipped / failed per request.
- Long-polling auto-detect and persistent local cache.

### Can break
| # | Sev | Issue | Where | Status |
|---|---|---|---|---|
| 1 | High | Any error whose message contains "index" triggers a download of up to 2,000 full requests per user (lists, counts, My Work). | `src/lib/firestore/requestList.js` | fixed (batch A) |
| 2 | Med | Dashboard "Assigned to me" uses legacy fields; "High priority" fetches 12 then filters out closed, can show none. | `src/features/dashboard/Dashboard.jsx` | fixed (batch A) |
| 3 | Med | Per-user counters check `done`/`in_progress`, never match `solved`/`wip`; `totalAssigned` only grows. | `src/lib/taskService.js` | fixed (batch B): unused per-user counters removed |
| 4 | Med | Filtered lists lag a save until the index trigger rewrites `statusKey` etc. | `src/lib/taskService.js` | open |
| 5 | Low | Status normalised in five places with different rules. | `taskConstants.js`, `metrics.js`, `requestIndex.ts`, `dashboardMetrics.ts` | open (batch B) |
| 6 | Low | Status Zapier event sent from the browser after the save; failures only in console. | `src/lib/taskService.js` | open |

### Cost drivers
| Driver | Fix | Status |
|---|---|---|
| Notification bell reads all of a user's notifications on every open/close | `orderBy createdAt desc, limit 20` | fixed (batch A) |
| Side panel reads 4 unbounded subcollections + uncached categories on every open | Limit, page, cache | fixed (batch B): newest 100 per history type, categories cached |
| Each status change: 5 writes + 4 function runs + Zapier | Drop duplicate writes / dead counters | open |
| Download-all fallback | Narrow to missing-index errors | fixed (batch A) |

### UX / productivity
- Bulk actions run sequentially including Zapier calls; add limited concurrency and progress.
- Notification badge only refreshes when the bell is opened.
- Side panel waits for full history before showing.
- Persistent cache keeps request data on shared machines; consider clearing on sign-out.

## Changes made (batches A and C)

Batch A — commit `dd74f26`. Batch C — rules commit `b245053` and the keyword/secrets commit after it.

### Search keywords (`searchKeywords`, request list and My Work search box)
Chosen with the product owner: **request ID, requester, systems, department**.

| Source field | Stored as |
|---|---|
| `ticketNumber` / `row_id` | Full ID (`req-2026-000014`) and the serial number (`14`) |
| `requesterEmail` / `requestor` / `requestedBy` | Full email, plus each name part from the email (`jane`, `wanjiru`) with prefixes |
| `requesterName` (if present) | Each word with prefixes |
| `systems` / `systems_involved` / `systemsInvolved` | Each word with prefixes (`net`, `nets`, … `netsuite`) |
| `department` / `departments` | Each word with prefixes |
| Assignee email | Full email only, no prefixes (so searching an email keeps working) |

Capped at 100 entries (was 500). No longer searchable: description, title, request type, countries, category.
Worst case is now ~3,200 index entries per request across the 32 keyword indexes (limit 40,000), so all filter + search combinations were kept.

### Topic words (`topicWords`, similar solved requests only)
Up to 40 whole words (no prefixes) from title, request type, systems, then description (longest first), minus common words.
Used only by `fetchSimilarSolved` with one index (`statusKey`, `topicWords`, `submittedAt desc`).

### Secrets
`ZAP_CALLBACK_SECRET` and `CLOUDINARY_API_SECRET` are now Secret Manager secrets bound with `defineSecret`, like `FORM_INGESTION_SECRET`. Plain env values are used only by the emulator.

### Deploy notes
1. `firebase functions:secrets:set ZAP_CALLBACK_SECRET` and `... CLOUDINARY_API_SECRET` before deploying functions; remove both names from `functions/.env*` files that deploy.
2. Deploy indexes first and wait until they finish building: `firebase deploy --only firestore:indexes`.
3. Deploy rules and functions, then press **Recount now** in Settings (or wait for the nightly job) so every request gets the new `searchKeywords` and `topicWords`. Until then, similar requests shows nothing and search uses the old keywords.
4. Rules now require a verified `@sunking.com` or `@greenlightplanet.com` email. Google accounts are always verified; an email/password account must verify its email first.
