import { Link } from 'react-router-dom';
import { ShieldExclamationIcon } from '@heroicons/react/24/outline';

export default function Unauthorized() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
      <div className="max-w-md w-full card p-8 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-700 mb-5">
          <ShieldExclamationIcon className="h-7 w-7" />
        </div>
        <h1 className="text-xl font-bold text-slate-900">Access restricted</h1>
        <p className="mt-3 text-sm text-slate-600 leading-relaxed">
          You don&apos;t have permission to view this page. Ask an admin to upgrade your role if you need access.
        </p>
        <Link to="/dashboard" className="btn-primary mt-6 inline-flex w-full justify-center">
          Go to dashboard
        </Link>
      </div>
    </div>
  );
}
