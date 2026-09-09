import { normalizeTaskStatus, statusToDisplay, statusToLegacy } from '../constants/taskConstants';
import { DEFAULT_CONVERSION_CRITERIA } from '../constants/catalog';

function asArray(value) {
  if (!value) return [];
  if (Array.isArray(value)) return value.filter(Boolean);
  return String(value)
    .split(/[,;|]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function toDate(value) {
  if (!value) return null;
  if (value?.toDate) return value.toDate();
  if (value instanceof Date) return value;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

function generateTitle(description) {
  const clean = String(description || '').replace(/\s+/g, ' ').trim();
  return clean.length > 80 ? `${clean.slice(0, 80)}…` : clean || 'Untitled task';
}

/**
 * Map Zapier/`requests` docs OR canonical `tasks` docs into the README Task shape.
 * Preserves original fields for backward-compatible UI.
 */
export function normalizeIntakeDoc(id, data = {}, sourceCollection = 'tasks') {
  const description =
    data.description ||
    data.improvement_description ||
    data.title ||
    '';
  const title = data.title || generateTitle(description);
  const status = normalizeTaskStatus(data.status || data.request_status);
  const priorityRaw = data.priority || data.request_priority || 'medium';
  const priority = String(priorityRaw).toLowerCase();
  const systemsInvolved = asArray(data.systemsInvolved || data.systems_involved);
  const countries = asArray(data.countries || data.benefiting_market || data.country);
  const department =
    data.department ||
    asArray(data.departments)[0] ||
    data.departments ||
    '';
  const dueDate = toDate(
    data.dueDate || data.estimated_closure_date || data.estimatedClosureDate
  );
  const isProject = Boolean(data.isProject || data.linkedProjectId || data.projectId);
  const projectId = data.projectId || data.linkedProjectId || null;

  const taskLike = {
    type: data.type || data.improvement_type || '',
    systemsInvolved,
    countries,
    department,
    estimatedHours: Number(data.estimatedHours || data.estimated_hours || 0) || 0,
  };
  const { suggest, criteriaMet } = checkConversionCriteria(taskLike);

  return {
    // Canonical Task fields (README)
    id,
    title,
    description,
    type: taskLike.type,
    systemsInvolved,
    department,
    countries,
    status,
    statusLabel: statusToDisplay(status),
    priority,
    requestedBy: data.requestedBy || data.requestor || data.addedBy || '',
    assignedTo: data.assignedTo || data.assigned_to || '',
    dueDate,
    isProject,
    projectId,
    estimatedHours: taskLike.estimatedHours,
    actualHours: Number(data.actualHours || 0) || 0,
    resolutionHours: data.resolutionHours ?? null,
    tags: asArray(data.tags),
    attachments: data.attachments || [],
    createdAt: toDate(data.createdAt || data.created_at || data.timestamp),
    updatedAt: toDate(data.updatedAt || data.updated_at),
    completedAt: toDate(data.completedAt),
    startedAt: toDate(data.startedAt),
    isOverdue: Boolean(data.isOverdue),
    suggestConversion: data.suggestConversion ?? suggest,
    conversionCriteriaMet: data.conversionCriteriaMet || criteriaMet,

    // Legacy / Zapier mirrors (UI still uses some of these)
    _sourceCollection: sourceCollection,
    row_id: data.row_id,
    improvement_description: description,
    improvement_type: taskLike.type,
    systems_involved: systemsInvolved.join(', '),
    departments: department,
    benefiting_market: countries.join(', '),
    requestor: data.requestor || data.requestedBy || '',
    assigned_to: data.assignedTo || data.assigned_to || '',
    request_status: statusToLegacy(status),
    request_priority:
      priority.charAt(0).toUpperCase() + priority.slice(1),
    estimated_closure_date: dueDate
      ? dueDate.toISOString().slice(0, 10)
      : data.estimated_closure_date || null,
    linkedProjectId: projectId,
    triageSize: data.triageSize,
    timestamp: data.timestamp,
    completion_time: data.completion_time,
    observation: data.observation || '',
    implementationDocumentation: data.implementationDocumentation || null,
  };
}

export function checkConversionCriteria(task, criteria = DEFAULT_CONVERSION_CRITERIA) {
  const met = [];
  if ((task.systemsInvolved?.length || 0) >= (criteria.minSystems || 3)) met.push('systems');
  if ((task.countries?.length || 0) >= (criteria.minCountries || 3)) met.push('countries');
  if (task.department && (criteria.minDepartments || 1) <= 1) met.push('departments');
  if ((task.estimatedHours || 0) >= (criteria.minEstimatedHours || 40)) met.push('effort');
  if (task.type && (criteria.autoConvertTypes || []).includes(task.type)) met.push('type');
  return { suggest: met.length > 0, criteriaMet: met };
}
