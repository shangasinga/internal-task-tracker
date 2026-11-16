# ADR 003 — Participants (contributors) without multi-assignment

**Status:** Accepted (2026-11-16)
**Context:** Stakeholders asked for the ability to assign requests to multiple people / pick requests as a team.

## Decision

Keep the single-owner model (`assigned_to` / `assignment.userEmail`) unchanged. Add an
optional `participants: string[]` field (max 4) recording contributors who helped solve a
request. Participants:

- must be active Administrators or Members, never the owner, never notified;
- are editable while the request is in progress and confirmed in the solve flow;
- do not affect SLA notifications, routing, locks, or completion metrics (owner only).

## Why not full multi-assignment

Multi-assignee was analyzed and rejected for now (see discussion, 2026-11): it is a
schema-level change touching routing, `assigneeKey` indexes, notification fan-out, and
Firestore Rules (which currently contain no assignment validation at all). The stakeholder
answers confirmed the need is workload visibility and contribution credit — not shared
SLA accountability: overdue reminders stay owner-only, anyone with a member/admin role
may solve, and completion metrics count for the owner.

## Consequences

- Rollback is trivial (ignore the field). No index migration; no Zapier recipient changes
  (the status payload gains one comma-joined `participants` field).
- "Requests I participated in" filtering is possible later via `array-contains` plus a new
  composite index, only if usage demonstrates the need (README §8.3).
- If stakeholders later need true shared ownership, this field, the picker UI, and the
  eligibility plumbing carry over; the remaining work is the assignment-model change
  scoped in the original analysis.
