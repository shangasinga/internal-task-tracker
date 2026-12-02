import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { CheckCircleIcon, ClockIcon, PauseCircleIcon } from '@heroicons/react/24/outline';
import { fetchPublicStatus } from '../../lib/statusLink';

const STEPS = [
  { id: 'scoping', label: 'Received' },
  { id: 'wip', label: 'In progress' },
  { id: 'solved', label: 'Solved' },
];

function stepIndex(status) {
  if (status === 'solved' || status === 'closed') return 2;
  if (status === 'wip') return 1;
  return 0;
}

function formatDate(iso) {
  return iso ? new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }) : '';
}

function Shell({ children }) {
  return (
    <div className="min-h-screen bg-slate-50 px-4 py-10">
      <div className="mx-auto max-w-xl">
        <div className="mb-6 flex items-center gap-3">
          <span className="app-mark h-9 w-9 text-base" aria-hidden="true">B</span>
          <div>
            <p className="text-sm font-bold text-slate-900">BMS Tracker</p>
            <p className="text-[11px] font-medium text-amber-700">SunKing Business Systems</p>
          </div>
        </div>
        {children}
        <p className="mt-6 text-center text-xs text-slate-400">
          This private link shows the progress of one request. Reply to the team&apos;s email if you have questions.
        </p>
      </div>
    </div>
  );
}

/** Public, read-only progress page a requester opens from their private link. */
export default function RequestStatusPage() {
  const { token } = useParams();
  const [state, setState] = useState({ loading: true, request: null, error: false });

  useEffect(() => {
    let mounted = true;
    fetchPublicStatus(token)
      .then((request) => mounted && setState({ loading: false, request, error: false }))
      .catch(() => mounted && setState({ loading: false, request: null, error: true }));
    return () => {
      mounted = false;
    };
  }, [token]);

  if (state.loading) {
    return (
      <Shell>
        <div className="card p-6 text-sm text-slate-500">Loading your request…</div>
      </Shell>
    );
  }

  if (!state.request) {
    return (
      <Shell>
        <div className="card p-6">
          <h1 className="text-lg font-semibold text-slate-900">
            {state.error ? 'We could not load this request right now' : 'This link is not valid'}
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            {state.error
              ? 'Please try again in a few minutes.'
              : 'Check that the whole link was copied from the email, or ask the BMS team for a new one.'}
          </p>
        </div>
      </Shell>
    );
  }

  const r = state.request;
  const paused = r.status === 'on_hold' || r.status === 'deferred';
  const current = stepIndex(r.status);

  return (
    <Shell>
      <div className="card p-6">
        <p className="font-mono text-xs text-slate-500">{r.ticketNumber}</p>
        <h1 className="mt-1 text-lg font-semibold text-slate-900">{r.title}</h1>

        <div className="mt-4 inline-flex items-center gap-2 rounded-full bg-amber-50 px-3 py-1 text-sm font-semibold text-amber-800">
          {r.status === 'solved' ? <CheckCircleIcon className="h-4 w-4" /> : paused ? <PauseCircleIcon className="h-4 w-4" /> : <ClockIcon className="h-4 w-4" />}
          {r.statusLabel}
        </div>

        {!paused && (
          <ol className="mt-6 grid grid-cols-3 gap-2" aria-label="Progress">
            {STEPS.map((step, i) => (
              <li key={step.id} className="text-center">
                <div className={`h-1.5 rounded-full ${i <= current ? 'bg-amber-500' : 'bg-slate-200'}`} />
                <p className={`mt-2 text-xs font-medium ${i <= current ? 'text-slate-900' : 'text-slate-400'}`}>{step.label}</p>
              </li>
            ))}
          </ol>
        )}
        {paused && (
          <p className="mt-4 text-sm text-slate-600">
            Work on this request is paused for now. The team will email you when it moves again.
          </p>
        )}

        <dl className="mt-6 grid grid-cols-2 gap-4 border-t border-slate-100 pt-4 text-sm">
          {r.submittedAt && (
            <div>
              <dt className="text-xs text-slate-500">Submitted</dt>
              <dd className="font-medium text-slate-900">{formatDate(r.submittedAt)}</dd>
            </div>
          )}
          {r.updatedAt && (
            <div>
              <dt className="text-xs text-slate-500">Last update</dt>
              <dd className="font-medium text-slate-900">{formatDate(r.updatedAt)}</dd>
            </div>
          )}
          {r.expectedBy && (
            <div>
              <dt className="text-xs text-slate-500">Expected by</dt>
              <dd className="font-medium text-slate-900">{formatDate(r.expectedBy)}</dd>
            </div>
          )}
          {r.solvedAt && (
            <div>
              <dt className="text-xs text-slate-500">Solved on</dt>
              <dd className="font-medium text-slate-900">{formatDate(r.solvedAt)}</dd>
            </div>
          )}
          {r.owner && (
            <div>
              <dt className="text-xs text-slate-500">Handled by</dt>
              <dd className="font-medium text-slate-900">{r.owner}</dd>
            </div>
          )}
        </dl>
      </div>
    </Shell>
  );
}
