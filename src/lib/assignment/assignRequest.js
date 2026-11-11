/**
 * Assignment helpers (README Phase 6).
 * Manual assign/reassign sets manualAssignmentLock so automatic routing cannot overwrite.
 */
import {
  collection,
  doc,
  getDoc,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../../../firebaseConfig';
import { normalizeRole, ROLES } from '../../constants/roles';
import { queueZapierEvent } from '../zapier';

async function loadUserByEmail(email) {
  const key = String(email || '')
    .toLowerCase()
    .trim();
  if (!key) return null;
  const byEmail = await getDoc(doc(db, 'users', key));
  if (byEmail.exists()) return { id: byEmail.id, ...byEmail.data() };
  return null;
}

export function isEligibleAssignee(user) {
  if (!user) return false;
  if (user.isActive === false || user.status === 'disabled') return false;
  const role = normalizeRole(user.role);
  return role === ROLES.ADMIN || role === ROLES.MEMBER;
}

/**
 * Assign or reassign a request. Viewers/disabled users cannot be assignees.
 */
export async function assignRequest({
  requestId,
  collectionName = 'requests',
  assigneeEmail,
  assignedBy,
  reason = '',
  isReassign = false,
  version = null,
}) {
  if (isReassign && !String(reason || '').trim()) {
    throw new Error('Reassignment requires a reason');
  }

  const user = await loadUserByEmail(assigneeEmail);
  if (!isEligibleAssignee(user)) {
    throw new Error('Assignee must be an active Administrator or Member');
  }

  const ref = doc(db, collectionName, requestId);
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error('Request not found');

  const prev = snap.data() || {};
  if (version != null && prev.version != null && Number(prev.version) !== Number(version)) {
    throw new Error('Request was updated by someone else. Refresh and try again.');
  }

  const assignment = {
    userEmail: String(assigneeEmail).toLowerCase().trim(),
    displayName: user.displayName || assigneeEmail,
    assignedBy: assignedBy || '',
    source: 'manual',
    reason: reason || (isReassign ? 'Reassigned' : 'Assigned'),
    manualAssignmentLock: true,
    assignedAt: serverTimestamp(),
  };

  const batch = writeBatch(db);
  batch.update(ref, {
    assignment,
    assigned_to: assignment.userEmail,
    assignedTo: assignment.userEmail,
    manualAssignmentLock: true,
    version: (Number(prev.version) || 0) + 1,
    updatedAt: serverTimestamp(),
    updated_at: serverTimestamp(),
  });

  const auditRef = doc(collection(ref, 'auditEvents'));
  batch.set(auditRef, {
    eventType: isReassign ? 'request.reassigned' : 'request.assigned',
    actorEmail: assignedBy || '',
    requestId,
    reason: assignment.reason,
    changes: [
      {
        field: 'assignment',
        previousValue: prev.assignment?.userEmail || prev.assigned_to || null,
        newValue: assignment.userEmail,
      },
    ],
    createdAt: serverTimestamp(),
  });

  await batch.commit();

  await queueZapierEvent('task_assigned', {
    taskId: requestId,
    requestId,
    ticketNumber: prev.ticketNumber || prev.row_id,
    assignedTo: assignment.userEmail,
    assignedBy,
  });

  return assignment;
}

export async function selfAssignRequest({ requestId, collectionName, currentUser }) {
  return assignRequest({
    requestId,
    collectionName,
    assigneeEmail: currentUser?.email,
    assignedBy: currentUser?.email,
    reason: 'Self-assigned',
    isReassign: false,
  });
}
