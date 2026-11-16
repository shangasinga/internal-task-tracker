# Apps Script adapter (Phase 4)

Role: Google Form submit trigger only. The Cloud Function owns validation, Request IDs, and Firestore.

## Install on the intake form

1. Open the Google Form → **Extensions → Apps Script**.
2. Replace `Code.gs` with `apps/script/Code.gs` from this repo.
3. **Project Settings → Script properties**:
   - `INGEST_URL` = `https://us-central1-bms-task-mgt.cloudfunctions.net/ingestFormSubmission`
   - `FORM_INGESTION_SECRET` = the same value as Cloud Functions `FORM_INGESTION_SECRET`
   - `TEAM_NOTIFY_EMAIL` (optional, default `bms@sunking.com`) = group recipient for the submit notification
   - `TEAM_NOTIFY_FROM_NAME` (optional, default `BMS Automation Intake`) = From display name
   - `TEAM_NOTIFY_ENABLED` (optional, default `true`) = `false` disables the email without redeploying
4. Run `verifyIngestEndpoint`. It must log HTTP 200.
5. Run `installFormSubmitTrigger` once and approve the permissions. That creates the installable **On form submit** trigger on `onFormSubmit`.

## Team notification

Every submission also emails the group (`bms@sunking.com` by default) through MailApp with the
allocated Request ID, request type, systems, description, department, countries, priority, time
requirement, Assign To, requester, timestamp, and form response ID. If ingestion to the Cloud
Function fails, the email is still sent and flagged `INGESTION FAILED` so the team can act.

The email is sent **as the account that owns the trigger**. Authorize/install this script under
`bms.scripts@sunking.com`, otherwise the From address will be whatever account authorized it
(MailApp's `name` only sets the display name, not the mailbox). The requester-facing
confirmation email is unchanged — it still goes through Cloud Functions → Zapier; this adapter
email is internal only and duplicates no Zapier destination.

Quota: MailApp on Workspace allows 1,500 emails/day — far above the ~400 submissions/month
planning assumption.

## Hard rules

- No Zapier URLs
- No Cloudinary secrets
- No Firestore admin credentials
- Idempotency key = form response ID (`sourceResponseId`)
- Retries reuse that same ID so a second delivery does not create a second request
- The notification email never throws into `onFormSubmit` — intake succeeds or fails on its own
