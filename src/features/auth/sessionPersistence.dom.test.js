// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement as h } from 'react';
import { act, cleanup, render, renderHook, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';

const fake = vi.hoisted(() => ({
  authListener: null,
  listeners: {},
  signOut: null,
}));

vi.mock('../../../firebaseConfig', () => ({ db: { type: 'db' }, auth: { type: 'auth' }, analytics: null }));

vi.mock('firebase/auth', () => {
  fake.signOut = vi.fn(async () => {
    fake.authListener?.(null);
  });
  return {
    onAuthStateChanged: (_auth, cb) => {
      fake.authListener = cb;
      return () => {
        fake.authListener = null;
      };
    },
    signOut: (...args) => fake.signOut(...args),
    GoogleAuthProvider: class {},
    signInWithPopup: vi.fn(),
    signInWithRedirect: vi.fn(),
    getRedirectResult: async () => null,
    signInWithEmailAndPassword: vi.fn(),
  };
});

vi.mock('firebase/firestore', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    doc: (_db, ...segments) => ({ path: segments.join('/'), id: segments[segments.length - 1] }),
    onSnapshot: (ref, next, error) => {
      fake.listeners[ref.path] = { next, error };
      return () => {
        delete fake.listeners[ref.path];
      };
    },
  };
});

vi.mock('../../lib/firestore/api', () => ({ fetchOrgSettings: async () => null }));

const { default: AuthProvider } = await import('../../hooks/AuthContext');
const { default: ProtectedRoute } = await import('./services/ProtectedRoutes');
const { default: Login } = await import('./pages/Login');
const { useUserProfile } = await import('../../hooks/useUserProfile');
const { LAST_ACTIVITY_KEY } = await import('../../lib/sessionIdle');

const USER = { uid: 'uid-1', email: 'member@sunking.com' };
const PROFILE = { email: USER.email, role: 'member', isActive: true, status: 'active' };
const MINUTE = 60 * 1000;

function emit(path, data) {
  const listener = fake.listeners[path];
  if (!listener) throw new Error(`No listener on ${path}`);
  listener.next({ id: path.split('/').pop(), exists: () => Boolean(data), data: () => data });
}

let visited = [];
function LocationLog() {
  const location = useLocation();
  visited.push(location.pathname);
  return null;
}

function renderApp(startPath) {
  return render(
    h(
      MemoryRouter,
      { initialEntries: [startPath] },
      h(
        AuthProvider,
        null,
        h(LocationLog),
        h(
          Routes,
          null,
          h(Route, { path: '/login', element: h(Login) }),
          h(Route, { path: '/tasks', element: h(ProtectedRoute, null, h('p', null, 'Tasks page')) }),
          h(Route, { path: '/dashboard', element: h(ProtectedRoute, null, h('p', null, 'Dashboard page')) })
        )
      )
    )
  );
}

async function restoreSession(profile = PROFILE) {
  await act(async () => {
    fake.authListener(USER);
  });
  await act(async () => {
    if (fake.listeners[`users/${USER.email}`]) emit(`users/${USER.email}`, profile);
  });
}

beforeEach(() => {
  visited = [];
  fake.listeners = {};
  fake.signOut.mockClear();
  localStorage.clear();
});

afterEach(() => {
  cleanup();
});

describe('session after a browser reload', () => {
  it('keeps the person on the page they reloaded', async () => {
    localStorage.setItem(LAST_ACTIVITY_KEY, String(Date.now() - 10 * MINUTE));
    renderApp('/tasks');
    await restoreSession();

    expect(await screen.findByText('Tasks page')).toBeTruthy();
    expect(visited).not.toContain('/login');
    expect(fake.signOut).not.toHaveBeenCalled();
  });

  it('does not treat the render before the profile arrives as signed out', async () => {
    renderApp('/tasks');
    await act(async () => {
      fake.authListener(USER);
    });
    expect(visited).not.toContain('/login');

    await act(async () => {
      emit(`users/${USER.email}`, PROFILE);
    });
    expect(await screen.findByText('Tasks page')).toBeTruthy();
    expect(visited).not.toContain('/login');
  });

  it('signs out when the last activity was more than an hour ago', async () => {
    localStorage.setItem(LAST_ACTIVITY_KEY, String(Date.now() - 61 * MINUTE));
    renderApp('/tasks');
    await restoreSession();

    await waitFor(() => expect(fake.signOut).toHaveBeenCalled());
    expect(await screen.findByText('Sign in to your workspace')).toBeTruthy();
    expect(localStorage.getItem(LAST_ACTIVITY_KEY)).toBeNull();
  });

  it('sends a signed-in person who opens the login page to the dashboard', async () => {
    localStorage.setItem(LAST_ACTIVITY_KEY, String(Date.now()));
    renderApp('/login');
    await restoreSession();

    expect(await screen.findByText('Dashboard page')).toBeTruthy();
  });

  it('clears a leftover activity time when nobody is signed in', async () => {
    localStorage.setItem(LAST_ACTIVITY_KEY, String(Date.now() - 5 * 60 * MINUTE));
    renderApp('/login');
    await act(async () => {
      fake.authListener(null);
    });

    expect(localStorage.getItem(LAST_ACTIVITY_KEY)).toBeNull();
  });
});

describe('useUserProfile', () => {
  it('reports loading on the first render for a new uid', () => {
    const { result } = renderHook(() => useUserProfile(USER.uid, USER.email));
    expect(result.current.loading).toBe(true);
    expect(result.current.profile).toBeNull();
  });

  it('picks up a profile created after the first snapshot', async () => {
    const { result } = renderHook(() => useUserProfile(USER.uid, USER.email));
    await act(async () => {
      emit(`users/${USER.email}`, null);
    });
    await act(async () => {
      emit(`users/${USER.uid}`, null);
    });
    expect(result.current.loading).toBe(false);
    expect(result.current.profile).toBeNull();

    await act(async () => {
      emit(`users/${USER.email}`, PROFILE);
    });
    expect(result.current.profile?.email).toBe(USER.email);
    expect(result.current.isActive).toBe(true);
  });

  it('applies a deactivation while the session is open', async () => {
    const { result } = renderHook(() => useUserProfile(USER.uid, USER.email));
    await act(async () => {
      emit(`users/${USER.email}`, PROFILE);
    });
    expect(result.current.isActive).toBe(true);

    await act(async () => {
      emit(`users/${USER.email}`, { ...PROFILE, isActive: false, status: 'disabled' });
    });
    expect(result.current.isActive).toBe(false);
  });
});
