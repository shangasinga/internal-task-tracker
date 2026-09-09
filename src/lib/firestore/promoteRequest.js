import {
  doc,
  collection,
  writeBatch,
  serverTimestamp,
  increment,
  getDoc,
} from 'firebase/firestore';
import { db } from '../../../firebaseConfig';
import {
  bumpAppMetrics,
  projectStatusDeltas,
  requestStatusDeltas,
} from './metrics';
import {
  canonicalRequestFields,
  getRequestStatus,
  getRequestPriority,
  getRequestDueDate,
} from '../../utils/requestUtils';
import { getTemplateById } from '../../constants/phaseTemplates';
import { fetchOrgSettings } from './api';

const PRIORITY_RANK = { Low: 1, Medium: 2, High: 3, Critical: 4 };

function validateConversionCriteria(request, criteria = {}) {
  const minPriority = criteria.minPriority || 'High';
  const reqPriority = getRequestPriority(request);
  if ((PRIORITY_RANK[reqPriority] || 0) < (PRIORITY_RANK[minPriority] || 0)) {
    throw new Error(`Conversion requires priority ${minPriority} or higher (current: ${reqPriority})`);
  }
  if (criteria.requireAssignee !== false && !request.assigned_to) {
    throw new Error('Assign someone to this task before converting to a project');
  }
  if (criteria.requireDueDate && !getRequestDueDate(request)) {
    throw new Error('Set a due date before converting to a project');
  }
}

function deriveProjectName(request, override) {
  if (override?.trim()) return override.trim().slice(0, 120);
  const desc = request.improvement_description || request.description || '';
  const trimmed = desc.trim().slice(0, 80);
  if (trimmed) return trimmed;
  return `Request ${request.row_id || request.id?.slice(0, 8) || 'new'}`;
}

function buildPhaseWrites(batch, { template, projectId, assignees, addedBy, nowIso }) {
  const phaseEmbeds = [];

  for (const phaseTpl of template.phases) {
    const phaseRef = doc(collection(db, 'projectPhases'));
    batch.set(phaseRef, {
      phaseName: phaseTpl.phaseName,
      phaseDescription: phaseTpl.phaseDescription || '',
      phaseStatus: phaseTpl.phaseStatus || 'Open',
      phasePriority: phaseTpl.phasePriority || 'Medium',
      phaseDueDate: '',
      projectId,
      templateKey: phaseTpl.templateKey,
      templateOrder: phaseTpl.order,
      phaseAssignees: assignees,
      stats: { taskCount: 0, openTasks: 0, completedTasks: 0 },
      addedBy,
      createdAt: serverTimestamp(),
    });
    phaseEmbeds.push({
      phaseId: phaseRef.id,
      phaseName: phaseTpl.phaseName,
      phaseStatus: phaseTpl.phaseStatus || 'Open',
      templateKey: phaseTpl.templateKey,
      addedAt: nowIso,
    });
  }

  return phaseEmbeds;
}

/** Create phases from a template on an existing project (no new project). */
export async function applyPhaseTemplateToProject({
  projectId,
  templateId,
  assignees = [],
  currentUser,
}) {
  const template = getTemplateById(templateId);
  if (!projectId) throw new Error('Project is required');

  const projectRef = doc(db, 'projects', projectId);
  const projectSnap = await getDoc(projectRef);
  if (!projectSnap.exists()) throw new Error('Project not found');
  const existingPhases = projectSnap.data().projectPhases || [];

  const batch = writeBatch(db);
  const nowIso = new Date().toISOString();
  const phaseEmbeds = buildPhaseWrites(batch, {
    template,
    projectId,
    assignees,
    addedBy: currentUser?.email,
    nowIso,
  });

  batch.update(projectRef, {
    phaseTemplateId: templateId,
    projectPhases: [...existingPhases, ...phaseEmbeds],
    'stats.phaseCount': increment(phaseEmbeds.length),
    'stats.openPhases': increment(phaseEmbeds.length),
    updatedAt: serverTimestamp(),
  });

  await batch.commit();
  return { phaseCount: phaseEmbeds.length };
}

/** Promote an intake request into a delivery project with linked phases. */
export async function promoteRequestToProject({
  request,
  templateId = 'standard-delivery',
  projectName,
  projectDueDate,
  currentUser,
}) {
  if (!request?.id) throw new Error('Invalid request');
  if (request.linkedProjectId) {
    throw new Error('This request is already linked to a project');
  }

  const org = await fetchOrgSettings();
  const criteria = org?.conversionCriteria || {};
  validateConversionCriteria(request, criteria);
  const triageSize = criteria.autoTriageSize || 'large';

  const template = getTemplateById(templateId);
  const batch = writeBatch(db);
  const projectRef = doc(collection(db, 'projects'));
  const requestRef = doc(db, 'requests', request.id);
  const now = new Date();
  const nowIso = now.toISOString();
  const projectStatus = 'Open';
  const assignees = request.assigned_to ? [request.assigned_to] : [];
  const name = deriveProjectName(request, projectName);

  const phaseEmbeds = buildPhaseWrites(batch, {
    template,
    projectId: projectRef.id,
    assignees,
    addedBy: currentUser?.email,
    nowIso,
  });

  batch.set(projectRef, {
    projectName: name,
    projectDescription: request.improvement_description || '',
    projectTeam: request.departments || request.benefiting_market || '',
    projectPriority: getRequestPriority(request),
    projectStatus,
    projectType: request.improvement_type || 'From request',
    projectStakeholders: request.requestor || '',
    projectLeads: assignees,
    projectMembers: assignees,
    systemsInvolved: request.systems_involved || '',
    originRequestId: request.id,
    phaseTemplateId: templateId,
    projectStartDate: nowIso.split('T')[0],
    projectDueDate: projectDueDate || getRequestDueDate(request) || '',
    projectCreationMonth: now.toLocaleString('default', { month: 'long' }),
    projectCreationYear: now.getFullYear(),
    projectPhases: phaseEmbeds,
    stats: {
      phaseCount: phaseEmbeds.length,
      openPhases: phaseEmbeds.length,
      completedPhases: 0,
      overduePhases: 0,
      taskCount: 0,
    },
    addedBy: currentUser?.email,
    createdAt: serverTimestamp(),
  });

  const oldStatus = getRequestStatus(request);
  const newStatus = 'In review';

  batch.update(requestRef, {
    ...canonicalRequestFields({ status: newStatus }),
    linkedProjectId: projectRef.id,
    triageSize,
    promotedAt: serverTimestamp(),
    promotedBy: currentUser?.email,
    updatedAt: serverTimestamp(),
  });

  const activityRef = doc(collection(requestRef, 'activity'));
  batch.set(activityRef, {
    type: 'promoted_to_project',
    projectId: projectRef.id,
    projectName: name,
    templateId,
    user: currentUser?.email,
    createdAt: serverTimestamp(),
  });

  const historyRef = doc(collection(projectRef, 'history'));
  batch.set(historyRef, {
    event: 'Created from request',
    from: request.id,
    to: name,
    user: currentUser?.email,
    timestamp: serverTimestamp(),
  });

  bumpAppMetrics(batch, {
    'projects.total': 1,
    ...projectStatusDeltas(null, projectStatus),
    ...requestStatusDeltas(oldStatus, newStatus),
  });

  await batch.commit();

  return {
    projectId: projectRef.id,
    projectName: name,
    phaseCount: phaseEmbeds.length,
  };
}
