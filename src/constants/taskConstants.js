import { STATUS_LABELS } from '@tracker/contracts';

/** Canonical v2 request statuses */
export const REQUEST_STATUS_OPTIONS = [
  { value: 'scoping', label: 'Scoping' },
  { value: 'wip', label: 'WIP' },
  { value: 'on_hold', label: 'On Hold' },
  { value: 'deferred', label: 'Deferred' },
  { value: 'solved', label: 'Solved' },
  { value: 'closed', label: 'Closed' },
];

const LEGACY_TO_CANONICAL = {
  new: 'scoping',
  open: 'scoping',
  scoping: 'scoping',
  in_review: 'scoping',
  approved: 'scoping',
  in_progress: 'wip',
  'in-progress': 'wip',
  wip: 'wip',
  testing: 'wip',
  on_hold: 'on_hold',
  'on-hold': 'on_hold',
  deferred: 'deferred',
  done: 'solved',
  complete: 'solved',
  completed: 'solved',
  solved: 'solved',
  closed: 'closed',
  cancelled: 'deferred',
  canceled: 'deferred',
};

/** Normalize any legacy or v2 status to canonical RequestStatus */
export function normalizeRequestStatus(raw) {
  if (!raw) return 'scoping';
  const s = String(raw).trim().toLowerCase().replace(/\s+/g, '_');
  return LEGACY_TO_CANONICAL[s] || LEGACY_TO_CANONICAL[String(raw).trim().toLowerCase()] || 'scoping';
}

export function statusToDisplay(raw) {
  const key = normalizeRequestStatus(raw);
  return STATUS_LABELS[key] || key;
}

/** @deprecated use normalizeRequestStatus — kept for gradual migration */
export function normalizeTaskStatus(raw) {
  return normalizeRequestStatus(raw);
}

/** @deprecated */
export function statusToLegacy(canonical) {
  return statusToDisplay(canonical);
}

export const TASK_STATUSES = REQUEST_STATUS_OPTIONS.map((s) => ({
  value: s.label,
  label: s.label,
}));
