import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  startAfter,
} from 'firebase/firestore';
import { db } from '../../../firebaseConfig';
import { normalizeRequest } from '../../utils/requestUtils';

const PAGE_SIZE = 20;

export async function fetchProjectsPage({ pageSize = PAGE_SIZE, lastDoc = null, statusFilter = null } = {}) {
  let q = query(collection(db, 'projects'), orderBy('createdAt', 'desc'), limit(pageSize));
  if (lastDoc) {
    q = query(collection(db, 'projects'), orderBy('createdAt', 'desc'), startAfter(lastDoc), limit(pageSize));
  }
  const snapshot = await getDocs(q);
  let items = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));

  if (statusFilter && statusFilter !== 'All') {
    items = items.filter(
      (p) => (p.projectStatus || '').toLowerCase() === statusFilter.toLowerCase()
    );
  }

  return {
    items,
    lastDoc: snapshot.docs[snapshot.docs.length - 1] || null,
    hasMore: snapshot.docs.length === pageSize,
  };
}

export async function fetchAllProjects() {
  const q = query(collection(db, 'projects'), orderBy('createdAt', 'desc'));
  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
}

async function readRequestDocs({ pageSize, lastDoc = null, ordered = true } = {}) {
  const col = collection(db, 'requests');
  if (!ordered) {
    const snapshot = await getDocs(query(col, limit(pageSize)));
    return snapshot;
  }
  const fields = ['submittedAt', 'createdAt', 'created_at'];
  for (const field of fields) {
    try {
      const q = lastDoc
        ? query(col, orderBy(field, 'desc'), startAfter(lastDoc), limit(pageSize))
        : query(col, orderBy(field, 'desc'), limit(pageSize));
      const snapshot = await getDocs(q);
      if (!snapshot.empty) return snapshot;
    } catch {
      /* field missing or index not ready */
    }
  }
  return getDocs(query(col, limit(pageSize)));
}

export async function fetchRequestsPage({ pageSize = PAGE_SIZE, lastDoc = null } = {}) {
  const snapshot = await readRequestDocs({ pageSize, lastDoc });
  const items = snapshot.docs.map((d) => normalizeRequest({ id: d.id, ...d.data() }));
  return {
    items,
    lastDoc: snapshot.docs[snapshot.docs.length - 1] || null,
    hasMore: snapshot.docs.length === pageSize,
  };
}

export async function fetchAllRequests() {
  const snapshot = await getDocs(collection(db, 'requests'));
  return snapshot.docs.map((d) => normalizeRequest({ id: d.id, ...d.data() }));
}

export async function fetchPhasesByProject(projectId) {
  const phasesRef = collection(db, 'projectPhases');
  const snapshot = await getDocs(phasesRef);
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .filter((p) => p.projectId === projectId);
}

export async function fetchRecentProjects(count = 3) {
  const q = query(collection(db, 'projects'), orderBy('createdAt', 'desc'), limit(count));
  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function fetchRecentRequests(count = 4) {
  const snapshot = await readRequestDocs({ pageSize: count });
  return snapshot.docs.map((d) => normalizeRequest({ id: d.id, ...d.data() }));
}

export async function fetchOrgSettings() {
  const { getDoc } = await import('firebase/firestore');
  const snap = await getDoc(doc(db, 'org', 'settings'));
  if (!snap.exists()) {
    return {
      organizationName: 'BMS Tech Tracker',
      timezone: 'Africa/Nairobi',
      defaultSlaDays: 14,
    };
  }
  return snap.data();
}
