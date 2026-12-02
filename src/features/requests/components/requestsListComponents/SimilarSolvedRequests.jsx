import { useEffect, useState } from 'react';
import { ArrowTopRightOnSquareIcon, LinkIcon } from '@heroicons/react/24/outline';
import { fetchSimilarSolved } from '../../../../lib/firestore/similarRequests';

function formatDay(ms) {
  return ms ? new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '';
}

/** Solved requests that share words with this one, so the team can reuse past work. */
export default function SimilarSolvedRequests({ row, nameOf = (email) => email.split('@')[0] }) {
  const [state, setState] = useState({ loading: true, items: [] });

  useEffect(() => {
    if (!row?.id) return undefined;
    let mounted = true;
    setState({ loading: true, items: [] });
    fetchSimilarSolved(row)
      .then((items) => mounted && setState({ loading: false, items }))
      .catch(() => mounted && setState({ loading: false, items: [] }));
    return () => {
      mounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [row?.id]);

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4">
      <h3 className="text-sm font-semibold text-slate-800">Similar solved work</h3>
      <p className="mt-1 text-xs text-slate-500">Solved requests that share words with this one, with the links saved on them.</p>

      {state.loading ? (
        <p className="mt-3 text-sm text-slate-500">Looking for similar requests…</p>
      ) : state.items.length === 0 ? (
        <p className="mt-3 rounded-lg border border-slate-100 bg-slate-50 px-3 py-3 text-sm text-slate-600">
          No similar solved requests yet.
        </p>
      ) : (
        <ul className="mt-3 divide-y divide-slate-100">
          {state.items.map((item) => (
            <li key={item.id} className="py-2.5 first:pt-0 last:pb-0">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-900">{item.title}</p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    <span className="font-mono">{item.ticketNumber}</span>
                    {item.solver ? ` · solved by ${nameOf(item.solver)}` : ''}
                    {item.solvedMillis ? ` · ${formatDay(item.solvedMillis)}` : ''}
                  </p>
                </div>
                <a
                  href={`/tasks?q=${encodeURIComponent(item.ticketNumber)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-amber-700 hover:bg-amber-50"
                  aria-label={`Open ${item.ticketNumber} in a new tab`}
                >
                  Open
                  <ArrowTopRightOnSquareIcon className="h-3.5 w-3.5" />
                </a>
              </div>
              {item.links.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {item.links.map((link) => (
                    <a
                      key={link.url}
                      href={link.url}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="inline-flex max-w-[14rem] items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:border-amber-300"
                    >
                      <LinkIcon className="h-3 w-3 shrink-0 text-slate-400" />
                      <span className="truncate">{link.label}</span>
                    </a>
                  ))}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
