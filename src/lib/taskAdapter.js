import { normalizeTaskStatus, statusToDisplay, statusToLegacy } from '../constants/taskConstants';
import { DEFAULT_CONVERSION_CRITERIA } from '../constants/catalog';
import { displayText } from '../utils/displayText';

function asArray(value) {
  if (!value) return [];
  const source = Array.isArray(value) ? value : displayText(value).split(/[,;|]/);
  return source.map((item) => displayText(item).trim()).filter(Boolean);
}

function toDate(value) {
  if (!value) return null;
  try {
    if (typeof value?.toDate === 'function') {
      const date = value.toDate();
      return date instanceof Date && !Number.isNaN(date.getTime()) ? date : null;
    }
  } catch {
    return null;
  }
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value === 'string' || typeof value === 'number') {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  return null;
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
  const description = displayText(
    data.description || data.improvement_description || data.title || ''
  );
  const title = displayText(data.title) || generateTitle(description);
  const status = normalizeTaskStatus(data.status || data.request_status);
  const priorityRaw = data.priority || data.submittedPriority || data.request_priority || 'medium';
  const priority = String(priorityRaw).toLowerCase();
  const systemsInvolved = asArray(
    data.systemsInvolved || data.systems_involved || data.systems
  );
  const countries = asArray(data.countries || data.benefiting_market || data.country);
  const department = displayText(
    data.department || asArray(data.departments)[0] || data.departments || ''
  );
  const requester = displayText(
    data.requestedBy || data.requestor || data.requesterEmail || data.addedBy || ''
  );
  const assignee =
    (typeof data.assignedTo === 'string' ? data.assignedTo : '') ||
    (typeof data.assigned_to === 'string' ? data.assigned_to : '') ||
    data.assignment?.userEmail ||
    data.assignedTo?.userEmail ||
    data.assigned_to?.userEmail ||
    data.submittedAssignee ||
    '';
  const assigneeNotes =
    data.assignee_notes ||
    data.assigneeNotes ||
    data.assignment?.reason ||
    '';
  const ticketNumber = data.ticketNumber || data.row_id || id;
  const dueDate = toDate(
    data.dueDate ||
      data.estimated_closure_date ||
      data.estimatedClosureDate ||
      data.slaDueAt
  );
  const isProject = Boolean(data.isProject || data.linkedProjectId || data.projectId);
  const projectId = data.projectId || data.linkedProjectId || null;

  const taskLike = {
    type: data.type || data.improvement_type || data.requestType || '',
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
    requestedBy: requester,
    assignedTo: typeof assignee === 'string' ? assignee : String(assignee || ''),
    dueDate,
    isProject,
    projectId,
    estimatedHours: taskLike.estimatedHours,
    actualHours: Number(data.actualHours || 0) || 0,
    resolutionHours: data.resolutionHours ?? null,
    tags: asArray(data.tags),
    attachments: data.attachments || [],
    createdAt: toDate(data.createdAt || data.created_at || data.submittedAt || data.timestamp),
    updatedAt: toDate(data.updatedAt || data.updated_at),
    completedAt: toDate(data.completedAt),
    startedAt: toDate(data.startedAt),
    isOverdue: Boolean(data.isOverdue),
    suggestConversion: data.suggestConversion ?? suggest,
    conversionCriteriaMet: data.conversionCriteriaMet || criteriaMet,

    // Legacy / Zapier mirrors (UI still uses some of these)
    _sourceCollection: sourceCollection,
    row_id: ticketNumber,
    ticketNumber,
    improvement_description: description,
    improvement_type: taskLike.type,
    systems_involved: systemsInvolved.join(', '),
    departments: department,
    benefiting_market: countries.join(', '),
    requestor: requester,
    requesterEmail: data.requesterEmail || requester,
    assigned_to: typeof assignee === 'string' ? assignee : String(assignee || ''),
    participants: asArray(data.participants).length
      ? asArray(data.participants)
      : data.supported_by
        ? [String(data.supported_by).trim().toLowerCase()].filter(Boolean)
        : [],
    assignee_notes: typeof assigneeNotes === 'string' ? assigneeNotes : String(assigneeNotes || ''),
    assigned_by: data.assigned_by || data.assignment?.assignedBy || '',
    request_status: statusToLegacy(status),
    request_priority:
      priority.charAt(0).toUpperCase() + priority.slice(1),
    estimated_closure_date: dueDate
      ? dueDate.toISOString().slice(0, 10)
      : data.estimated_closure_date || null,
    estimated_closure_days:
      data.estimated_closure_days ?? data.timeRequirementDays ?? null,
    timeRequirementDays:
      data.timeRequirementDays ?? data.estimated_closure_days ?? null,
    linkedProjectId: projectId,
    triageSize: data.triageSize,
    timestamp: data.timestamp,
    completion_time: data.completion_time,
    observation: displayText(data.observation || ''),
    needsClarification: Boolean(data.needsClarification || data.flags?.needsClarification),
    needsRework: Boolean(data.needsRework || data.flags?.needsRework),
    flagReason: displayText(data.flagReason || data.needsReviewReason || ''),
    categoryTag: typeof data.categoryTag === 'string' && data.categoryTag.trim().toLowerCase() !== 'other'
      ? data.categoryTag.trim().toLowerCase()
      : '',
    categoryName: displayText(data.categoryName || ''),
    implementationDocumentation: data.implementationDocumentation || null,
    solvedAt: toDate(data.solvedAt),
    statusToken: typeof data.statusToken === 'string' ? data.statusToken : '',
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
