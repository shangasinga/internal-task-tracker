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

export async function fetchRequestsPage({ pageSize = PAGE_SIZE, lastDoc = null } = {}) {
  let q = query(collection(db, 'requests'), orderBy('created_at', 'desc'), limit(pageSize));
  if (lastDoc) {
    q = query(collection(db, 'requests'), orderBy('created_at', 'desc'), startAfter(lastDoc), limit(pageSize));
  }
  try {
    const snapshot = await getDocs(q);
    return {
      items: snapshot.docs.map((d) => normalizeRequest({ id: d.id, ...d.data() })),
      lastDoc: snapshot.docs[snapshot.docs.length - 1] || null,
      hasMore: snapshot.docs.length === pageSize,
    };
  } catch {
    const snapshot = await getDocs(collection(db, 'requests'));
    const all = snapshot.docs.map((d) => normalizeRequest({ id: d.id, ...d.data() }));
    return { items: all.slice(0, pageSize), lastDoc: null, hasMore: all.length > pageSize };
  }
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
  try {
    const q = query(collection(db, 'requests'), orderBy('created_at', 'desc'), limit(count));
    const snapshot = await getDocs(q);
    return snapshot.docs.map((d) => normalizeRequest({ id: d.id, ...d.data() }));
  } catch {
    const snapshot = await getDocs(collection(db, 'requests'));
    return snapshot.docs
      .map((d) => normalizeRequest({ id: d.id, ...d.data() }))
      .slice(0, count);
  }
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
