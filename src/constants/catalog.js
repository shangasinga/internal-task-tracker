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

export const TASK_STATUSES = [
  { value: 'new', label: 'New' },
  { value: 'in_review', label: 'In review' },
  { value: 'approved', label: 'Approved' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'testing', label: 'Testing' },
  { value: 'done', label: 'Done' },
  { value: 'cancelled', label: 'Cancelled' },
];

export const PRIORITIES = [
  { value: 'critical', label: 'Critical' },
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

/** Intake collection: Zapier currently writes here; dual-support `tasks` */
export const INTAKE_COLLECTIONS = ['tasks', 'requests'];
export const PRIMARY_INTAKE_COLLECTION = 'tasks';
