// ============================================================
// src/constants/projectConstants.js
// Single source of truth for all project/phase/task enums
// ============================================================

export const MEMBERS = [
  { value: "ian.kamanda@sunking.com", label: "Ian Kamanda" },
  { value: "singa.shanga@sunking.com", label: "Shanga Singa" },
  { value: "timothy.kiplelgo@sunking.com", label: "Timothy Kiplelgo" },
  { value: "meresia.opiyo@sunking.com", label: "Meresia Opiyo" },
  { value: "margaret.wangui@sunking.com", label: "Margaret Wangui" },
  { value: "janet.chesire@sunking.com", label: "Janet Chesire" },
  { value: "boluwatife.amusan@sunking.com", label: "Boluwatife Amusan" },
  { value: "clarence.wagah@sunking.com", label: "Clarence Wagah" },
];

// Leads can be the same pool or a subset — adjust as needed
export const LEADS = [...MEMBERS];

export const PROJECT_STATUSES = [
  { value: "Open", label: "Open" },
  { value: "In-Progress", label: "In Progress" },
  { value: "In-Review", label: "In Review" },
  { value: "Completed", label: "Completed" },
  { value: "Archived", label: "Archived" },
];

export const PHASE_STATUSES = [
  { value: "Open", label: "Open" },
  { value: "In-Progress", label: "In Progress" },
  { value: "In-Review", label: "In Review" },
  { value: "Completed", label: "Completed" },
  { value: "Archived", label: "Archived" },
];

export const TASK_STATUSES = [
  { value: "Open", label: "Open" },
  { value: "In-Progress", label: "In Progress" },
  { value: "In-Review", label: "In Review" },
  { value: "Completed", label: "Completed" },
  { value: "Archived", label: "Archived" },
];

export const PRIORITIES = [
  { value: "Low", label: "Low" },
  { value: "Medium", label: "Medium" },
  { value: "High", label: "High" },
  { value: "Critical", label: "Critical" },
];

export const TEAMS = [
  { value: "Functional", label: "Functional Team" },
  { value: "Technical", label: "Technical Team" },
];

export const PROJECT_TYPES = [
  { value: "Technology", label: "Technology" },
  { value: "Process Improvement", label: "Process Improvement" },
  { value: "Compliance / Regulatory", label: "Compliance / Regulatory" },
  { value: "Customer Experience", label: "Customer Experience" },
  { value: "Other", label: "Other" },
];

// Filter dropdown options (includes 'All')
export const PROJECT_FILTER_OPTIONS = [
  { value: "All", label: "All Projects" },
  ...PROJECT_STATUSES.map((s) => ({ value: s.value, label: `${s.label} Projects` })),
];

export const PHASE_FILTER_OPTIONS = [
  { value: "All", label: "All Phases" },
  ...PHASE_STATUSES.map((s) => ({ value: s.value, label: `${s.label} Phases` })),
];

export const TASK_FILTER_OPTIONS = [
  { value: "All", label: "All Tasks" },
  ...TASK_STATUSES.map((s) => ({ value: s.value, label: `${s.label} Tasks` })),
];

export const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export const PAGE_SIZE = 20;
