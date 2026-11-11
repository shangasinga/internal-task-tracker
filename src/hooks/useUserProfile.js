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
  const [loading, setLoading] = useState(!!userId);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!userId) {
      setProfile(null);
      setLoading(false);
      setError(null);
      return undefined;
    }

    let settled = false;
    let unsubEmail = null;
    let unsubUid = null;
    setLoading(true);
    setError(null);

    const finish = (nextProfile, nextError = null) => {
      if (settled) return;
      settled = true;
      setProfile(nextProfile);
      setError(nextError);
      setLoading(false);
    };

    const timeoutId = setTimeout(() => {
      finish(null, new Error('FIRESTORE_TIMEOUT'));
    }, PROFILE_LOAD_TIMEOUT_MS);

    const emailKey = String(userEmail || '')
      .toLowerCase()
      .trim();

    const attachUidFallback = () => {
      unsubUid = onSnapshot(
        doc(db, 'users', userId),
        (snap) => {
          clearTimeout(timeoutId);
          if (snap.exists()) {
            finish(normalizeProfile(snap.id, snap.data()));
          } else {
            finish(null);
          }
        },
        (err) => {
          clearTimeout(timeoutId);
          console.error('useUserProfile error:', err);
          finish(null, err);
        }
      );
    };

    if (emailKey) {
      unsubEmail = onSnapshot(
        doc(db, 'users', emailKey),
        (snap) => {
          if (snap.exists()) {
            clearTimeout(timeoutId);
            finish(normalizeProfile(snap.id, snap.data()));
            return;
          }
          if (!unsubUid) attachUidFallback();
        },
        () => {
          if (!unsubUid) attachUidFallback();
        }
      );
    } else {
      attachUidFallback();
    }

    return () => {
      settled = true;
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
