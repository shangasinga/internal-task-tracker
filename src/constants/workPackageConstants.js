// Work package (delivery task) constants — OpenProject-inspired, mapped to existing statuses

export const WP_TYPES = [
  { value: 'Task', label: 'Task' },
  { value: 'Milestone', label: 'Milestone' },
  { value: 'Deliverable', label: 'Deliverable' },
];

/** Board / list columns (matches phaseTasks / projectConstants) */
export const WP_STATUSES = [
  { value: 'Open', label: 'Open' },
  { value: 'In-Progress', label: 'In progress' },
  { value: 'In-Review', label: 'In review' },
  { value: 'Completed', label: 'Completed' },
];

const STATUS_ALIASES = {
  open: 'Open',
  new: 'Open',
  'in-progress': 'In-Progress',
  'in progress': 'In-Progress',
  wip: 'In-Progress',
  'in-review': 'In-Review',
  'in review': 'In-Review',
  completed: 'Completed',
  done: 'Completed',
  complete: 'Completed',
  archived: 'Archived',
};

export function normalizeWpStatus(raw) {
  if (!raw) return 'Open';
  const key = String(raw).toLowerCase().trim();
  if (STATUS_ALIASES[key]) return STATUS_ALIASES[key];
  // Already canonical
  if (WP_STATUSES.some((s) => s.value === raw)) return raw;
  return 'Open';
}

export function isWpDone(status) {
  const s = normalizeWpStatus(status);
  return s === 'Completed' || s === 'Archived';
}
