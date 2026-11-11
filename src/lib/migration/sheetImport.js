/**
 * Historical Sheet migration helpers (README Phase 13) — dry-run / mapping only.
 * Does not send notifications; production import goes through CF ingest with migration=true.
 */

const LEGACY_STATUS_MAP = {
  new: 'scoping',
  open: 'scoping',
  'in progress': 'wip',
  'in_progress': 'wip',
  wip: 'wip',
  'on hold': 'on_hold',
  on_hold: 'on_hold',
  deferred: 'deferred',
  done: 'solved',
  complete: 'solved',
  completed: 'solved',
  solved: 'solved',
  closed: 'closed',
  cancelled: 'deferred',
};

export function mapLegacyStatus(raw) {
  const key = String(raw || '')
    .trim()
    .toLowerCase();
  return LEGACY_STATUS_MAP[key] || null;
}

/**
 * Profile rows for dry-run reconciliation.
 * @returns {{ total, mappable, needsReview, samples }}
 */
export function dryRunSheetRows(rows = []) {
  const samples = [];
  let mappable = 0;
  let needsReview = 0;

  for (const row of rows) {
    const sourceResponseId = String(
      row.sourceResponseId || row.responseId || row.id || ''
    ).trim();
    const days = Number(row.timeRequirementDays ?? row.days ?? row['Time Requirement']);
    const status = mapLegacyStatus(row.status || row.Status);
    const daysOk = Number.isInteger(days) && days >= 1 && days <= 90;
    const ok = Boolean(sourceResponseId) && daysOk && status;

    if (ok) mappable += 1;
    else needsReview += 1;

    if (samples.length < 25) {
      samples.push({
        sourceResponseId: sourceResponseId || null,
        mappedStatus: status,
        daysOk,
        needsReview: !ok,
        raw: row,
      });
    }
  }

  return {
    total: rows.length,
    mappable,
    needsReview,
    skipped: 0,
    failed: 0,
    samples,
  };
}

/** Build CF ingest payload with migration flags (suppress notifications). */
export function toMigrationIngestPayload(row) {
  return {
    sourceResponseId: String(row.sourceResponseId || row.responseId || row.id || '').trim(),
    source: 'sheet_migration',
    migration: true,
    suppressNotifications: true,
    requesterEmail: row.requesterEmail || row.Email || '',
    title: row.title || row.Description || row.description || '',
    description: row.description || row.Description || '',
    priority: row.priority || row.Priority || 'medium',
    timeRequirementDays: row.timeRequirementDays ?? row.days,
    submittedAt: row.submittedAt || row.Timestamp || new Date().toISOString(),
  };
}
