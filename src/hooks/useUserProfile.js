import { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../../firebaseConfig';
import { normalizeRole } from '../constants/roles';

const PROFILE_LOAD_TIMEOUT_MS = 15000;

/**
 * Live user profile from Firestore — used for RBAC and deactivation enforcement.
 * Times out so login is not stuck forever when Firestore is unreachable.
 */
export function useUserProfile(userId) {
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

    const ref = doc(db, 'users', userId);
    const unsub = onSnapshot(
      ref,
      (snap) => {
        clearTimeout(timeoutId);
        if (snap.exists()) {
          const data = snap.data();
          finish({
            id: snap.id,
            ...data,
            role: normalizeRole(data.role),
            isActive: data.isActive !== false,
          });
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

    return () => {
      settled = true;
      clearTimeout(timeoutId);
      unsub();
    };
  }, [userId]);

  return {
    profile,
    loading,
    error,
    isActive: profile ? profile.isActive !== false : null,
    role: profile?.role || null,
  };
}
