import { Link } from 'react-router-dom';
import { ShieldExclamationIcon, ArrowRightOnRectangleIcon } from '@heroicons/react/24/outline';
import { useAuth } from '../../../hooks/AuthContext';

export default function AccountDisabled() {
  const { logout, userProfile } = useAuth();

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
      <div className="max-w-md w-full card p-8 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-red-600 mb-5">
          <ShieldExclamationIcon className="h-7 w-7" />
        </div>
        <h1 className="text-xl font-bold text-slate-900">Account deactivated</h1>
        <p className="mt-3 text-sm text-slate-600 leading-relaxed">
          {userProfile?.email ? (
            <>
              Access for <strong>{userProfile.email}</strong> has been disabled by an administrator.
            </>
          ) : (
            'Your account access has been disabled by an administrator.'
          )}
        </p>
        {userProfile?.deactivationReason && (
          <p className="mt-3 text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-left">
            <span className="font-semibold text-slate-700">Reason: </span>
            {userProfile.deactivationReason}
          </p>
        )}
        <p className="mt-4 text-xs text-slate-500">
          Contact your Sun King workspace admin if you believe this is a mistake.
        </p>
        <div className="mt-6 flex flex-col gap-2">
          <button type="button" onClick={logout} className="btn-primary w-full gap-2">
            <ArrowRightOnRectangleIcon className="h-4 w-4" />
            Sign out
          </button>
          <Link to="/login" className="btn-secondary w-full text-center">
            Back to login
          </Link>
        </div>
      </div>
    </div>
  );
}
