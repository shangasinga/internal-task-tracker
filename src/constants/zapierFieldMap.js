/**
 * Zapier → Firestore field map for intake (`tasks` preferred; `requests` still supported).
 *
 * Configure Zapier to write to collection: tasks
 *
 * | Google Form / Zapier field     | Firestore field (tasks)   | Notes                          |
 * |--------------------------------|---------------------------|--------------------------------|
 * | Improvement description        | description               | title auto-derived (≤80 chars) |
 * | Improvement type               | type                      | Must match TASK_TYPES catalog  |
 * | Systems involved               | systemsInvolved (array)   | Split multi-select on commas   |
 * | Department(s)                  | department (string)       | Primary dept                   |
 * | Benefiting market / countries  | countries (array)         |                                |
 * | Requestor email/name           | requestedBy               |                                |
 * | (default)                      | status = "new"            |                                |
 * | (default)                      | priority = "medium"       |                                |
 * | (default)                      | isProject = false         |                                |
 * | Timestamp                      | createdAt                 | Use Zapier timestamp / now     |
 *
 * Outbound events from the app use VITE_ZAPIER_WEBHOOK_URL + `webhooks` collection
 * (see src/lib/zapier.js). Do not use Apps Script for sync.
 */
export const ZAPIER_INTAKE_NOTES = true;
