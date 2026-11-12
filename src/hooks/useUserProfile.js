import { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../../firebaseConfig';
import { normalizeRole } from '../constants/roles';

const PROFILE_LOAD_TIMEOUT_MS = 15000;

function normalizeProfile(id, data) {
  const status = String(data.status || (data.isActive === false ? 'disabled' : 'active')).toLowerCase();
  const blocked = status === 'disabled' || status === 'deactivated' || status === 'invited';
  return {
    id,
    ...data,
    role: normalizeRole(data.role),
    status,
    isActive: data.isActive !== false && !blocked,
  };
}

/**
 * Live user profile from Firestore — used for RBAC and deactivation enforcement.
 * Tries email-keyed doc first (v2), then uid-keyed legacy doc.
 */
export function useUserProfile(userId, userEmail) {
  const [profile, setProfile] = useState(null);
  const [error, setError] = useState(null);
  // Loading lasts until a result exists for this exact uid, so the render
  // right after a reload restores the user cannot be read as "no profile".
  const [loadedFor, setLoadedFor] = useState(null);
  const loading = Boolean(userId) && loadedFor !== userId;

  useEffect(() => {
    if (!userId) {
      setProfile(null);
      setError(null);
      setLoadedFor(null);
      return undefined;
    }

    let cancelled = false;
    let published = false;
    let unsubEmail = null;
    let unsubUid = null;
    // undefined = waiting for the first snapshot, null = no document.
    let emailProfile;
    let uidProfile;
    let uidError = null;
    let timeoutId = null;
    setError(null);

    const publish = (nextProfile, nextError = null) => {
      if (cancelled) return;
      published = true;
      clearTimeout(timeoutId);
      setProfile(nextProfile);
      setError(nextError);
      setLoadedFor(userId);
    };

    const resolve = () => {
      if (emailProfile) return publish(emailProfile);
      if (uidProfile === undefined) return undefined;
      return publish(uidProfile, uidProfile ? null : uidError);
    };

    timeoutId = setTimeout(() => {
      if (!published) publish(null, new Error('FIRESTORE_TIMEOUT'));
    }, PROFILE_LOAD_TIMEOUT_MS);

    const emailKey = String(userEmail || '')
      .toLowerCase()
      .trim();

    const attachUidFallback = () => {
      if (unsubUid) return;
      unsubUid = onSnapshot(
        doc(db, 'users', userId),
        (snap) => {
          uidError = null;
          uidProfile = snap.exists() ? normalizeProfile(snap.id, snap.data()) : null;
          resolve();
        },
        (err) => {
          console.error('useUserProfile error:', err);
          uidError = err;
          uidProfile = null;
          resolve();
        }
      );
    };

    if (emailKey) {
      unsubEmail = onSnapshot(
        doc(db, 'users', emailKey),
        (snap) => {
          emailProfile = snap.exists() ? normalizeProfile(snap.id, snap.data()) : null;
          if (emailProfile) {
            resolve();
            return;
          }
          attachUidFallback();
          resolve();
        },
        () => {
          emailProfile = null;
          attachUidFallback();
          resolve();
        }
      );
    } else {
      attachUidFallback();
    }

    return () => {
      cancelled = true;
      clearTimeout(timeoutId);
      if (unsubEmail) unsubEmail();
      if (unsubUid) unsubUid();
    };
  }, [userId, userEmail]);

  return {
    profile,
    loading,
    error,
    isActive: profile ? profile.isActive !== false : null,
    role: profile?.role || null,
  };
}
