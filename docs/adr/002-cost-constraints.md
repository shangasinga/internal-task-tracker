# ADR 002: Cost constraints and scale-to-zero

## Status
Accepted (README Build Pack v2 §17)

## Context
Target team is 9–14 users with ~400 requests/month. Budget target is
USD 0–10/month normal, investigate before USD 10, act before USD 15.

## Decision
1. No always-on servers, Compute Engine, Kubernetes, Cloud SQL, or load balancers.
2. Cloud Functions: request-driven, **minimum instances = 0**.
3. Firestore: cursor pagination, query `limit()`, no whole-collection listeners.
4. No paid Firestore PITR/backups or Cloud Storage in MVP without a new review.
5. Billing alerts at USD 5, USD 10, and USD 15.

## Consequences
- Cold starts are acceptable for this workload.
- Dashboard and list screens must stay bounded or cost alarms will fire.
- Historical migration must run in checkpoints with notification suppression.
