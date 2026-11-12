import {
  collection,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  writeBatch,
  query,
  orderBy,
  limit,
  where,
} from 'firebase/firestore';
import { db } from '../../firebaseConfig';
import { bumpAppMetrics } from './firestore/metrics';
import { normalizeRole, ROLES } from '../constants/roles';

const USERS = 'users';
const PRE_ENROLLED = 'preEnrolledUsers';
const AUDIT = 'userAuditLogs';

function normalizeEmail(email) {
  return String(email || '').toLowerCase().trim();
}

async function logUserAudit({ action, targetUserId, targetEmail, performedBy, details = {} }) {
  try {
    const batch = writeBatch(db);
    const ref = doc(collection(db, AUDIT));
    batch.set(ref, {
      action,
      targetUserId: targetUserId || null,
      targetEmail: targetEmail || null,
      performedBy: normalizeEmail(performedBy),
      details,
      timestamp: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    console.warn('user audit log skipped:', err.message);
  }
}

export async function fetchAllUsers() {
  const snap = await getDocs(collection(db, USERS));
  return snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (a.email || '').localeCompare(b.email || ''));
}

export async function fetchPendingInvites() {
  const snap = await getDocs(collection(db, PRE_ENROLLED));
  return snap.docs
    .map((d) => ({ id: d.id, email: d.id, ...d.data() }))
    .filter((u) => u.status !== 'revoked')
    .sort((a, b) => (a.email || '').localeCompare(b.email || ''));
}

export async function fetchUserAuditLogs(max = 50) {
  try {
    const q = query(collection(db, AUDIT), orderBy('timestamp', 'desc'), limit(max));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch {
    const snap = await getDocs(collection(db, AUDIT));
    return snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .slice(0, max);
  }
}

export async function inviteUser({ email, displayName, role, department, invitedBy }) {
  const normalizedEmail = normalizeEmail(email);
  if (!normalizedEmail) throw new Error('Email is required');

  const existingSnap = await getDocs(
    query(collection(db, USERS), where('email', '==', normalizedEmail))
  );
  if (!existingSnap.empty) {
    throw new Error('This user already has an account.');
  }

  const batch = writeBatch(db);
  batch.set(doc(db, PRE_ENROLLED, normalizedEmail), {
    email: normalizedEmail,
    displayName: displayName?.trim() || '',
    role: normalizeRole(role || ROLES.VIEWER),
    department: department?.trim() || '',
    status: 'pending',
    invitedAt: serverTimestamp(),
    invitedBy: invitedBy || '',
  });
  bumpAppMetrics(batch, { 'users.preEnrolled': 1 });
  await batch.commit();

  await logUserAudit({
    action: 'user_invited',
    targetEmail: normalizedEmail,
    performedBy: invitedBy,
    details: { role: normalizeRole(role), displayName },
  });

  return normalizedEmail;
}

export async function revokeInvite(email, performedBy) {
  const normalizedEmail = normalizeEmail(email);
  const batch = writeBatch(db);
  batch.delete(doc(db, PRE_ENROLLED, normalizedEmail));
  bumpAppMetrics(batch, { 'users.preEnrolled': -1 });
  await batch.commit();

  await logUserAudit({
    action: 'invite_revoked',
    targetEmail: normalizedEmail,
    performedBy,
  });
}

export async function updateUserRole({ userId, role, performedBy }) {
  const normalized = normalizeRole(role);

  const userRef = doc(db, USERS, userId);
  const snap = await getDoc(userRef);
  if (!snap.exists()) throw new Error('User not found');

  const prev = snap.data();
  const prevRole = normalizeRole(prev.role);

  if (prevRole === ROLES.ADMIN && normalized !== ROLES.ADMIN) {
    const all = await fetchAllUsers();
    const activeAdmins = all.filter(
      (u) =>
        normalizeRole(u.role) === ROLES.ADMIN &&
        u.isActive !== false &&
        u.status !== 'disabled' &&
        u.id !== userId
    );
    if (activeAdmins.length === 0) {
      throw new Error('Cannot demote the final active Administrator.');
    }
  }

  const batch = writeBatch(db);
  batch.update(userRef, {
    role: normalized,
    updatedAt: serverTimestamp(),
    updatedBy: performedBy,
  });
  await batch.commit();

  await logUserAudit({
    action: 'role_changed',
    targetUserId: userId,
    targetEmail: prev.email,
    performedBy,
    details: { from: prev.role, to: normalized },
  });
}

export async function setUserActiveStatus({ userId, isActive, performedBy, reason = '' }) {
  const userRef = doc(db, USERS, userId);
  const snap = await getDoc(userRef);
  if (!snap.exists()) throw new Error('User not found');

  const prev = snap.data();
  if (normalizeRole(prev.role) === ROLES.ADMIN && !isActive) {
    const all = await fetchAllUsers();
    const otherActiveAdmins = all.filter(
      (u) =>
        normalizeRole(u.role) === ROLES.ADMIN &&
        u.isActive !== false &&
        u.status !== 'disabled' &&
        u.id !== userId
    );
    if (otherActiveAdmins.length === 0) {
      throw new Error('Cannot disable the final active Administrator.');
    }
  }

  const updates = {
    isActive,
    status: isActive ? 'active' : 'disabled',
    updatedAt: serverTimestamp(),
    updatedBy: performedBy,
  };
  if (isActive) {
    updates.reactivatedAt = serverTimestamp();
    updates.deactivatedAt = null;
    updates.deactivatedBy = null;
    updates.deactivationReason = null;
  } else {
    updates.deactivatedAt = serverTimestamp();
    updates.deactivatedBy = performedBy;
    updates.deactivationReason = reason || '';
  }

  const batch = writeBatch(db);
  batch.update(userRef, updates);
  if (prev.isActive !== false && !isActive) {
    bumpAppMetrics(batch, { 'users.active': -1 });
  } else if (prev.isActive === false && isActive) {
    bumpAppMetrics(batch, { 'users.active': 1 });
  }
  await batch.commit();

  await logUserAudit({
    action: isActive ? 'user_reactivated' : 'user_deactivated',
    targetUserId: userId,
    targetEmail: prev.email,
    performedBy,
    details: { reason },
  });
}

export async function updateUserProfile({ userId, updates, performedBy }) {
  const userRef = doc(db, USERS, userId);
  const allowed = ['displayName', 'department', 'countries'];
  const payload = {};
  allowed.forEach((k) => {
    if (updates[k] !== undefined) payload[k] = updates[k];
  });
  payload.updatedAt = serverTimestamp();
  payload.updatedBy = performedBy;

  const batch = writeBatch(db);
  batch.update(userRef, payload);
  await batch.commit();
}

export function getUserStats(users = [], invites = []) {
  const active = users.filter((u) => u.isActive !== false);
  const deactivated = users.filter((u) => u.isActive === false);
  const pending = invites.filter((i) => i.status === 'pending' || !i.status);
  const admins = active.filter((u) => normalizeRole(u.role) === ROLES.ADMIN);

  return {
    total: users.length,
    active: active.length,
    deactivated: deactivated.length,
    pending: pending.length,
    admins: admins.length,
  };
}

export async function checkUserAccess(userId, email) {
  const emailKey = normalizeEmail(email);
  let snap = emailKey ? await getDoc(doc(db, USERS, emailKey)) : null;
  if (!snap?.exists() && userId) {
    snap = await getDoc(doc(db, USERS, userId));
  }
  if (!snap?.exists()) return { allowed: false, reason: 'no_profile' };
  const data = snap.data();
  const status = String(data.status || '').toLowerCase();
  if (data.isActive === false || status === 'deactivated' || status === 'disabled') {
    return { allowed: false, reason: 'deactivated', profile: data };
  }
  return { allowed: true, profile: data };
}

export async function isEmailPreEnrolled(email) {
  const snap = await getDoc(doc(db, PRE_ENROLLED, normalizeEmail(email)));
  return snap.exists() && snap.data()?.status !== 'revoked';
}
