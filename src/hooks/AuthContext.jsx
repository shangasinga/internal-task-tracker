import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import { auth } from '../../firebaseConfig';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import Spinner from '../components/Spinner';
import { useUserProfile } from './useUserProfile';

const AuthContext = createContext();
export const useAuth = () => useContext(AuthContext);

function AuthProvider({ children }) {
  const [currentUser, setCurrentUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const {
    profile,
    loading: profileLoading,
    isActive,
    error: profileError,
  } = useUserProfile(currentUser?.uid);

  const timeoutRef = useRef(null);
  const events = ['mouseover', 'mousedown', 'scroll', 'touchstart', 'keypress'];
  const SESSION_TIMEOUT = 24 * 60 * 60 * 1000;

  const handleLogout = useCallback(async () => {
    try {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
      await signOut(auth);
    } catch (err) {
      console.log(err);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
      setAuthLoading(false);
    });
    return unsubscribe;
  }, []);

  const resetTimeout = useCallback(() => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => {
      console.log('Session expired due to inactivity');
      handleLogout();
    }, SESSION_TIMEOUT);
  }, [handleLogout]);

  useEffect(() => {
    if (!currentUser) {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
      return undefined;
    }
    resetTimeout();
    events.forEach((event) => window.addEventListener(event, resetTimeout));
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      events.forEach((event) => window.removeEventListener(event, resetTimeout));
    };
  }, [currentUser, resetTimeout]);

  // Wait for profile only while Firestore is still loading (not after timeout/error)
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
