/**
 * Bounded request queries (README Phase 5).
 * Cursor pages of 25; no offset pagination; no unbounded list listeners.
 */
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  startAfter,
  where,
} from 'firebase/firestore';
import { db } from '../../../firebaseConfig';
import { normalizeRequestStatus } from '../../constants/taskConstants';
import { normalizeRequest } from '../../utils/requestUtils';

export const REQUEST_PAGE_SIZE = 25;

function mapDoc(d, sourceCollection = 'requests') {
  const data = d.data() || {};
  const { id: _ignored, ...fields } = data;
  return normalizeRequest({ ...fields, id: d.id, _sourceCollection: sourceCollection });
}

/**
 * Cursor page over canonical `requests` (falls back to legacy `tasks`).
 */
export async function fetchRequestsCursorPage({
  pageSize = REQUEST_PAGE_SIZE,
  cursor = null,
  status = null,
  classification = null,
  priority = null,
  orderField = 'submittedAt',
} = {}) {
  const col = collection(db, 'requests');
  const constraints = [];

  if (status && status !== 'All') {
    constraints.push(where('status', '==', normalizeRequestStatus(status)));
  }
  if (classification) {
    constraints.push(where('classification', '==', classification));
  }
  if (priority && priority !== 'All') {
    constraints.push(where('priority', '==', String(priority).toLowerCase()));
  }

  constraints.push(orderBy(orderField, 'desc'));
  if (cursor) constraints.push(startAfter(cursor));
  constraints.push(limit(pageSize));

  try {
    const snap = await getDocs(query(col, ...constraints));
    if (!snap.empty) {
      return {
        items: snap.docs.map(mapDoc),
        cursor: snap.docs[snap.docs.length - 1] || null,
        hasMore: snap.docs.length === pageSize,
        source: 'requests',
      };
    }
  } catch (err) {
    console.warn('requests cursor failed', err?.message);
  }

  // Documents written by form ingestion use submittedAt/createdAt.
  // An orderBy on a missing legacy field returns an empty page.
  try {
    const snap = await getDocs(query(col, limit(pageSize)));
    if (!snap.empty) {
      return {
        items: snap.docs.map(mapDoc),
        cursor: null,
        hasMore: snap.docs.length === pageSize,
        source: 'requests',
      };
    }
  } catch (err) {
    console.warn('requests list failed', err?.message);
  }

  const snap = await getDocs(
    query(collection(db, 'tasks'), orderBy('createdAt', 'desc'), limit(pageSize))
  );
  return {
    items: snap.docs.map((d) => mapDoc(d, 'tasks')),
    cursor: null,
    hasMore: false,
    source: 'tasks',
  };
}

export async function fetchRequestByTicketOrId(lookup) {
  const q = String(lookup || '').trim();
  if (!q) return null;

  const byId = await getDoc(doc(db, 'requests', q));
  if (byId.exists()) return mapDoc(byId);

  try {
    const snap = await getDocs(
      query(collection(db, 'requests'), where('ticketNumber', '==', q), limit(1))
    );
    if (!snap.empty) return mapDoc(snap.docs[0]);
  } catch {
    /* index may be missing */
  }

  try {
    const snap = await getDocs(
      query(collection(db, 'requests'), where('requesterEmail', '==', q.toLowerCase()), limit(5))
    );
    return snap.docs.map(mapDoc);
  } catch {
    return null;
  }
}

export async function fetchRequestDetail(requestId) {
  const snap = await getDoc(doc(db, 'requests', requestId));
  if (!snap.exists()) {
    const legacy = await getDoc(doc(db, 'tasks', requestId));
    if (!legacy.exists()) return null;
    return mapDoc(legacy, 'tasks');
  }
  return mapDoc(snap);
}
