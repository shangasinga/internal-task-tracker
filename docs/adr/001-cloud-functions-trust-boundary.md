# ADR 001: Cloud Functions as the trust boundary

## Status
Accepted (README Build Pack v2)

## Context
The previous client application posted Zapier webhooks and performed privileged
writes directly from the browser using `VITE_*` secrets. That pattern leaks
integration credentials and cannot enforce server-side idempotency, retries,
or SLA schedules.

## Decision
- Firebase Cloud Functions (2nd gen / Cloud Run, **min instances = 0**) own all
  trusted operations: form ingestion, Request ID allocation, Zapier outbox
  delivery/retries, callbacks, SLA/digest schedulers, and Cloudinary signing.
- Google Apps Script is limited to the Google Form submit trigger and bounded
  Sheets migration/export adapters that call the ingestion HTTPS endpoint.
- Zapier and Cloudinary secrets never appear in the browser bundle.

## Consequences
- Infrastructure adds Functions, Scheduler, Secret Manager, and deployment
  artifacts; cost remains bounded if scale-to-zero and batch limits are kept.
- Client code becomes thinner: UI mutations still go to Firestore under Rules,
  but secret integrations move server-side.
