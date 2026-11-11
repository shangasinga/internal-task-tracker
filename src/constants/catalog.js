/** Domain catalogs from Sun King Task Tracker spec (README §4) */

export const TASK_TYPES = [
  'Full Process Automation',
  'Single and Simple Automation',
  'System Configuration Change',
  'System New Improvement',
  'Troubleshooting Support',
  'Training Documentation Request',
  'Feature Exploration',
  'System Access and Key Request',
  'Data Deletion/Manipulation Request',
];

export const SYSTEMS = [
  'Zendesk',
  'Zapier',
  'Telerivet',
  'Ameyo',
  'Messaging (Whatsapp/Telegram etc.)',
  'Google Sheets',
  'Google Forms',
  'Integromat',
  'Litmos',
  'RM App',
  'Not sure',
];

export const DEPARTMENTS = [
  'Finance',
  'Operations',
  'Customer Service',
  'Training',
  'Sales',
  'Risk',
  'Data',
  'Program Managers',
  'Human Resources',
  'GAT',
  'Marketing',
  'Clean Cook',
  'ALL',
  'Other',
];

export const COUNTRIES = [
  'Kenya',
  'Uganda',
  'Tanzania',
  'Nigeria',
  'Myanmar',
  'India',
  'Zambia',
  'Mozambique',
  'Togo',
  'Cameroon',
  'Malawi',
  'South Africa',
  'Benin Republic',
  'Madagascar',
  'All of Africa',
  'All Markets (Global)',
  'Other',
];

/** Canonical v2 statuses (README §3.4) */
export const TASK_STATUSES = [
  { value: 'scoping', label: 'Scoping' },
  { value: 'wip', label: 'WIP' },
  { value: 'on_hold', label: 'On Hold' },
  { value: 'deferred', label: 'Deferred' },
  { value: 'solved', label: 'Solved' },
];

/** Canonical v2 priorities (README §3.1) — no critical */
export const PRIORITIES = [
  { value: 'high', label: 'High' },
  { value: 'medium', label: 'Medium' },
  { value: 'low', label: 'Low' },
];

export const PROJECT_PHASES = [
  { value: 'planning', label: 'Planning' },
  { value: 'development', label: 'Development' },
  { value: 'testing', label: 'Testing' },
  { value: 'deployment', label: 'Deployment' },
  { value: 'completed', label: 'Completed' },
];

export const PROJECT_STATUSES = [
  { value: 'active', label: 'Active' },
  { value: 'on_hold', label: 'On hold' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
];

/** Default conversion criteria (README §7) */
export const DEFAULT_CONVERSION_CRITERIA = {
  minSystems: 3,
  minDepartments: 3,
  minCountries: 3,
  minEstimatedHours: 40,
  autoConvertTypes: ['System New Improvement', 'Full Process Automation'],
  minDependencies: 2,
};

/** Canonical tickets live in `requests`. `tasks` is only the legacy copy. */
export const INTAKE_COLLECTIONS = ['requests', 'tasks'];
export const PRIMARY_INTAKE_COLLECTION = 'tasks';
