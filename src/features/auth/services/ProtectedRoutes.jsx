import { Navigate, Link } from 'react-router-dom';
import { useAuth } from '../../../hooks/AuthContext';
import Spinner from '../../../components/Spinner';

function ProtectedRoute({ children }) {
  const { currentUser, userProfile, isActive, loading, profileError, logout } = useAuth();

  if (loading) {
    return <Spinner />;
  }

  if (!currentUser) {
    return <Navigate to="/login" replace />;
  }

  // Firestore unreachable after auth — don't bounce to login in a loop
  if (profileError && !userProfile) {
    const isTimeout =
      profileError?.message === 'FIRESTORE_TIMEOUT' ||
      String(profileError?.message || '').includes('FIRESTORE');

    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
        <div className="max-w-md w-full card p-8 text-center space-y-4">
          <h1 className="text-xl font-bold text-slate-900">Can&apos;t reach Firestore</h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            {isTimeout
              ? 'Your browser authenticated, but Cloud Firestore did not respond in time. This is usually VPN, firewall, ad-blocker, or unstable network — not bad credentials.'
              : 'We could not load your user profile from Firestore.'}
          </p>
          <ul className="text-left text-xs text-slate-500 space-y-1.5 list-disc pl-5">
            <li>Disable VPN / try a different network (e.g. mobile hotspot)</li>
            <li>Allow <code className="text-amber-700">firestore.googleapis.com</code> in blockers</li>
            <li>Hard-refresh the page (Cmd+Shift+R)</li>
          </ul>
          <div className="flex flex-col gap-2 pt-2">
            <button type="button" className="btn-primary w-full" onClick={() => window.location.reload()}>
              Retry connection
            </button>
            <button type="button" className="btn-secondary w-full" onClick={logout}>
              Sign out
            </button>
            <Link to="/login" className="text-xs text-slate-500 hover:text-amber-700">
              Back to login
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // Profile missing — first login may still be provisioning
  if (currentUser && userProfile === null) {
    return <Navigate to="/login" replace />;
  }

  if (isActive === false) {
    return <Navigate to="/account-disabled" replace />;
  }

  return children;
}

export default ProtectedRoute;
