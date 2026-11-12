import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import { auth } from '../../firebaseConfig';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import Spinner from '../components/Spinner';
import { useUserProfile } from './useUserProfile';
import { fetchOrgSettings } from '../lib/firestore/api';
import {
  clearLastActivity,
  readLastActivity,
  remainingSessionMs,
  resolveSessionTimeoutHours,
  writeLastActivity,
} from '../lib/sessionIdle';

const AuthContext = createContext();
export const useAuth = () => useContext(AuthContext);

const ACTIVITY_EVENTS = ['mousedown', 'mousemove', 'keydown', 'scroll', 'touchstart'];
const CHECK_MS = 15000;
const HOUR_MS = 60 * 60 * 1000;

function AuthProvider({ children }) {
  const [currentUser, setCurrentUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const {
    profile,
    loading: profileLoading,
    isActive,
    error: profileError,
  } = useUserProfile(currentUser?.uid, currentUser?.email);

  const timeoutRef = useRef(null);
  const timeoutMsRef = useRef(HOUR_MS);
  const lastWriteRef = useRef(0);

  const handleLogout = useCallback(async () => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    clearLastActivity();
    try {
      await signOut(auth);
    } catch (err) {
      console.log(err);
    }
  }, []);

  const scheduleFromStamp = useCallback((lastActivityAt) => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    let stamp = lastActivityAt;
    if (!stamp) {
      stamp = Date.now();
      try {
        writeLastActivity(stamp);
      } catch {
        /* a storage failure must not sign the person out or blank the page */
      }
      lastWriteRef.current = stamp;
    }
    const left = remainingSessionMs(stamp, Date.now(), timeoutMsRef.current);
    if (left === 0) {
      handleLogout();
      return;
    }
    timeoutRef.current = setTimeout(() => {
      try {
        scheduleFromStamp(readLastActivity());
      } catch {
        /* keep the current session if the stamp cannot be read */
      }
    }, Math.min(left, CHECK_MS));
  }, [handleLogout]);

  const markActivity = useCallback(() => {
    try {
      const now = Date.now();
      if (now - lastWriteRef.current < 5000) return;
      lastWriteRef.current = now;
      writeLastActivity(now);
      scheduleFromStamp(now);
    } catch {
      /* activity tracking must not interrupt the click that woke it */
    }
  }, [scheduleFromStamp]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (!user) {
        try {
          clearLastActivity();
        } catch {
          /* storage may be unavailable */
        }
      }
      setCurrentUser(user);
      setAuthLoading(false);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!currentUser) {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
      return undefined;
    }

    let cancelled = false;

    const applyTimeout = (settings) => {
      if (cancelled) return;
      try {
        timeoutMsRef.current = resolveSessionTimeoutHours(settings) * HOUR_MS;
        const last = readLastActivity();
        if (!last) {
          const now = Date.now();
          writeLastActivity(now);
          lastWriteRef.current = now;
          scheduleFromStamp(now);
          return;
        }
        scheduleFromStamp(last);
      } catch {
        timeoutMsRef.current = HOUR_MS;
        scheduleFromStamp(Date.now());
      }
    };

    fetchOrgSettings().then(applyTimeout).catch(() => applyTimeout(null));

    const onVisible = () => {
      if (document.visibilityState === 'visible') scheduleFromStamp(readLastActivity());
    };
    document.addEventListener('visibilitychange', onVisible);
    ACTIVITY_EVENTS.forEach((event) => window.addEventListener(event, markActivity, { passive: true }));

    return () => {
      cancelled = true;
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      document.removeEventListener('visibilitychange', onVisible);
      ACTIVITY_EVENTS.forEach((event) => window.removeEventListener(event, markActivity));
    };
  }, [currentUser, markActivity, scheduleFromStamp]);

  const loading = authLoading || (!!currentUser && profileLoading);

  const value = {
    currentUser,
    userProfile: profile,
    isActive,
    profileError,
    logout: handleLogout,
    loading,
  };

  if (loading) {
    return <Spinner />;
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export default AuthProvider;
