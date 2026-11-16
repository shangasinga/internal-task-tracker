/**
 * Firestore writer for request participants (contributors).
 * Reads users for eligibility server-side so direct callers can't bypass rules
 * by constructing emails; notifications and metrics are intentionally untouched.
 */
import { collection, doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db } from '../../firebaseConfig';
import { getIntakeDocRef, assigneeEmail } from '../utils/requestUtils';
import { fetchActiveUsers } from '../hooks/useActiveUsers';
import {
  isEligibleParticipantUser,
  normalizeParticipants,
  validateParticipants,
} from './participants';

export async function fetchEligibleParticipantUsers() {
  const users = await fetchActiveUsers();
  return users.filter(isEligibleParticipantUser);
}

/**
 * Throws with a clear message when the list violates participant rules.
 * Owner = current `assigned_to` / `assignment.userEmail` of the given row.
 */
export async function assertValidParticipants(participants, row) {
  const eligible = await fetchEligibleParticipantUsers();
  const eligibleEmails = eligible.map((user) =>
    String(user.email || '').trim().toLowerCase()
  );
  const ownerEmail = assigneeEmail(
    row?.assigned_to || row?.assignedTo || row?.assignment
  );
  const result = validateParticipants(participants, { ownerEmail, eligibleEmails });
  if (!result.valid) throw new Error(result.error);
  return result.value;
}

/**
 * Persist the contributor list on the request and log one activity entry.
 * Returns the normalized list that was written.
 */
export async function updateRequestParticipants({
  row,
  participants,
  currentUserEmail,
  via = 'participants_updated',
}) {
  const value = await assertValidParticipants(participants, row);
  const previous = normalizeParticipants(row?.participants);
  const unchanged =
    previous.length === value.length && previous.every((email) => value.includes(email));

  const requestRef = getIntakeDocRef(db, row);
  const batch = writeBatch(db);
  batch.set(
    requestRef,
    {
      participants: value,
      updated_at: serverTimestamp(),
      updated_by: currentUserEmail || '',
    },
    { merge: true }
  );
  if (!unchanged) {
    const activityRef = doc(collection(requestRef, 'activity'));
    batch.set(activityRef, {
      type: via,
      participants: value,
      previous_participants: previous,
      user: currentUserEmail || '',
      timestamp: serverTimestamp(),
    });
  }
  await batch.commit();
  return value;
}
