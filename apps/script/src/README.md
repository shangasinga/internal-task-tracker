# Apps Script adapter (Phase 4)

Role: Google Form submit trigger only. The Cloud Function owns validation, Request IDs, and Firestore.

## Install on the intake form

1. Open the Google Form → **Extensions → Apps Script**.
2. Replace `Code.gs` with `apps/script/Code.gs` from this repo.
3. **Project Settings → Script properties**:
   - `INGEST_URL` = `https://us-central1-bms-task-mgt.cloudfunctions.net/ingestFormSubmission`
   - `FORM_INGESTION_SECRET` = the same value as Cloud Functions `FORM_INGESTION_SECRET`
4. Run `verifyIngestEndpoint`. It must log HTTP 200.
5. Run `installFormSubmitTrigger` once and approve the permissions. That creates the installable **On form submit** trigger on `onFormSubmit`.

## Hard rules

- No Zapier URLs
- No Cloudinary secrets
- No Firestore admin credentials
- Idempotency key = form response ID (`sourceResponseId`)
- Retries reuse that same ID so a second delivery does not create a second request
