import { TASK_STATUSES as CATALOG_STATUSES } from './catalog';

/** @deprecated use catalog.TASK_STATUSES — kept for older imports */
export const TASK_STATUSES = CATALOG_STATUSES.map((s) => ({
  value: s.label,
  label: s.label,
  legacy: legacyFor(s.value),
}));

function legacyFor(canonical) {
  const map = {
    new: ['Open', 'New', ''],
    in_review: ['Scoping', 'In review'],
    approved: ['Approved'],
    in_progress: ['WIP', 'Work In Progress', 'In progress', 'In-Progress'],
    testing: ['Testing'],
    done: ['Complete', 'Completed', 'Done'],
    cancelled: ['Deferred', 'On Hold', 'On-Hold', 'Cancelled', 'Canceled'],
  };
  return map[canonical] || [];
}

const TO_SNAKE = {
  new: 'new',
  open: 'new',
  'in review': 'in_review',
  scoping: 'in_review',
  approved: 'approved',
  'in progress': 'in_progress',
  'in-progress': 'in_progress',
  wip: 'in_progress',
  'work in progress': 'in_progress',
  testing: 'testing',
  done: 'done',
  complete: 'done',
  completed: 'done',
  cancelled: 'cancelled',
  canceled: 'cancelled',
  deferred: 'cancelled',
  'on-hold': 'cancelled',
  'on hold': 'cancelled',
};

const TO_DISPLAY = {
  new: 'New',
  in_review: 'In review',
  approved: 'Approved',
  in_progress: 'In progress',
  testing: 'Testing',
  done: 'Done',
  cancelled: 'Cancelled',
};

/** Canonical snake_case status */
export function normalizeTaskStatus(raw) {
  if (!raw) return 'new';
  const s = String(raw).trim().toLowerCase();
  if (TO_SNAKE[s]) return TO_SNAKE[s];
  if (TO_DISPLAY[s]) return s;
  return 'new';
}

export function statusToDisplay(canonical) {
  const key = normalizeTaskStatus(canonical);
  return TO_DISPLAY[key] || canonical;
}

/** Dual-write friendly label for Zapier/legacy sheets */
export function statusToLegacy(canonical) {
  const key = normalizeTaskStatus(canonical);
  const map = {
    new: 'Open',
    in_review: 'Scoping',
    approved: 'Approved',
    in_progress: 'WIP',
    testing: 'Testing',
    done: 'Complete',
    cancelled: 'On-Hold',
  };
  return map[key] || key;
}

export function getTemplateById() {
  return null;
}
