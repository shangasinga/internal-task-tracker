import {
  CheckCircleIcon,
  ExclamationTriangleIcon,
  UserGroupIcon,
  ClipboardDocumentListIcon,
  ArrowRightIcon,
  SparklesIcon,
  BoltIcon,
  PauseCircleIcon,
  ClockIcon,
} from '@heroicons/react/24/outline';
import { useQuery } from '@tanstack/react-query';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { db } from '../../../firebaseConfig';
import { getRequestDueDate, getRequestStatus, getRequestPriority } from '../../utils/requestUtils';
import StatusBadge from '../../components/shared/StatusBadge';
import { useAppMetrics } from '../../hooks/useAppMetrics';
import { useAuth } from '../../hooks/AuthContext';
import { Link } from 'react-router-dom';
import { fetchRecentRequests } from '../../lib/firestore/api';
import { normalizeRequestStatus } from '../../constants/taskConstants';
import { useActiveUsers } from '../../hooks/useActiveUsers';
import CategorySummary from './CategorySummary';
import MarketDepartmentReport from './MarketDepartmentReport';

const LIST_STALE_MS = 60 * 1000;

async function listAssignedToMe(email) {
  const me = String(email || '').trim().toLowerCase();
  if (!me) return [];
  const col = collection(db, 'requests');
  const [byField, byMap] = await Promise.all([
    getDocs(query(col, where('assigned_to', '==', me), limit(8))),
    getDocs(query(col, where('assignment.userEmail', '==', me), limit(8))),
  ]);
  const rows = new Map();
  [...byField.docs, ...byMap.docs].forEach((d) => {
    rows.set(d.id, { id: d.id, ...d.data() });
  });
  return [...rows.values()].slice(0, 8);
}

async function listHighPriority() {
  const snap = await getDocs(
    query(collection(db, 'requests'), where('priority', '==', 'high'), limit(12))
  );
  return snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .filter((row) => {
      const status = normalizeRequestStatus(row.status || row.request_status);
      return status !== 'solved' && status !== 'closed';
    })
    .slice(0, 5);
}

function getGreeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

const Dashboard = () => {
  const { currentUser } = useAuth();
  const { data: appMetrics, isLoading: metricsLoading } = useAppMetrics();
  const { data: activeUsers = [], isLoading: usersLoading } = useActiveUsers();
  const firstName = currentUser?.displayName?.split(' ')[0] || currentUser?.email?.split('@')[0];

  const { data: recentTasks = [], isLoading: tasksLoading } = useQuery({
    queryKey: ['recentTasks'],
    queryFn: () => fetchRecentRequests(6),
    staleTime: LIST_STALE_MS,
  });

  const { data: myAssigned = [], isLoading: mineLoading } = useQuery({
    queryKey: ['dashboardMine', currentUser?.email || ''],
    queryFn: () => listAssignedToMe(currentUser?.email),
    enabled: !!currentUser?.email,
    staleTime: LIST_STALE_MS,
  });

  const { data: highPriority = [], isLoading: highLoading } = useQuery({
    queryKey: ['dashboardHighPriority'],
    queryFn: listHighPriority,
    staleTime: LIST_STALE_MS,
  });

  const isLoading = metricsLoading || usersLoading || tasksLoading || mineLoading || highLoading;
  const requests = appMetrics?.requests || {};
  const tasks = {
    total: Number(requests.total || 0),
    done: Number(requests.solved ?? requests.complete ?? 0),
    inProgress: Number(requests.wip || 0),
    overdue: Number(requests.overdue || 0),
    scoping: Number(requests.scoping || 0),
    paused: Number(requests.on_hold ?? requests.onHold ?? 0) + Number(requests.deferred || 0),
  };

  const overdueCount = tasks.overdue;
  const attentionCount = overdueCount + tasks.scoping;
  const solvedPct =
    tasks.total > 0 ? Math.round((tasks.done / tasks.total) * 100) : 0;
  const users = activeUsers;

  return (
    <div className="space-y-6">
      <div className="dashboard-bento">
        <div className="dashboard-hero px-6 py-7 sm:px-8 sm:py-9">
          <div className="absolute inset-0 opacity-30 bg-[radial-gradient(600px_280px_at_100%_0%,rgba(251,191,36,0.5),transparent)] pointer-events-none" />
          <div className="relative">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-amber-300/90 flex items-center gap-2">
              <SparklesIcon className="h-4 w-4" />
              Automation Request Tracker
            </p>
            <h1 className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight">
              {getGreeting()}{firstName ? `, ${firstName}` : ''}
            </h1>
            <p className="mt-2 text-sm text-slate-300 max-w-lg leading-relaxed">
              {tasks.inProgress} in WIP · {tasks.scoping} in Scoping · {overdueCount} overdue in the active queue.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                to="/tasks"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 transition-colors"
              >
                <BoltIcon className="h-4 w-4" />
                Triage requests
              </Link>
              <Link
                to="/my-work"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold bg-white/10 hover:bg-white/15 border border-white/15 transition-colors"
              >
                My work <ArrowRightIcon className="h-4 w-4" />
              </Link>
              <Link
                to="/projects"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold bg-white/10 hover:bg-white/15 border border-white/15 transition-colors"
              >
                Projects filter
              </Link>
            </div>
          </div>
        </div>

        <div className="dashboard-attention flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 text-red-700">
              <ExclamationTriangleIcon className="h-5 w-5" />
              <span className="text-sm font-bold">Needs attention</span>
            </div>
            <p className="mt-3 text-4xl font-bold text-red-800 tabular-nums">
              {isLoading ? '—' : attentionCount}
            </p>
            <p className="text-sm text-red-600/80 mt-1">
              Overdue and unscoped requests
            </p>
          </div>
          <Link to="/my-work" className="mt-4 text-sm font-semibold text-red-700 hover:text-red-800 inline-flex items-center gap-1">
            My work <ArrowRightIcon className="h-4 w-4" />
          </Link>
        </div>

        <div className="dashboard-stat-strip">
          {[
            { label: 'Requests', value: tasks.total, sub: `${tasks.done} solved`, icon: ClipboardDocumentListIcon, to: '/tasks' },
            { label: 'WIP', value: tasks.inProgress, sub: 'active work', icon: ClockIcon, to: '/tasks' },
            { label: 'Paused', value: tasks.paused, sub: 'On Hold / Deferred', icon: PauseCircleIcon, to: '/tasks' },
            { label: 'Solved', value: tasks.done, sub: `${solvedPct}% of queue`, icon: CheckCircleIcon, to: '/tasks' },
          ].map((stat) => (
            <Link key={stat.label} to={stat.to} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm hover:border-amber-200 transition-colors">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{stat.label}</p>
                <stat.icon className="h-4 w-4 text-amber-600" />
              </div>
              <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
                {isLoading ? <span className="inline-block h-7 w-10 bg-slate-100 animate-pulse rounded" /> : stat.value}
              </p>
              <p className="text-xs text-slate-500 mt-0.5">{stat.sub}</p>
            </Link>
          ))}
        </div>

        <CategorySummary />

        <MarketDepartmentReport />

        <section className="dashboard-panel dashboard-panel-wide">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Assigned to me</h2>
              <p className="text-xs text-slate-500 mt-0.5">Your active request queue</p>
            </div>
            <Link to="/my-work" className="text-xs font-semibold text-amber-700 hover:text-amber-800">
              My work →
            </Link>
          </div>
          <div className="p-5 grid gap-3 sm:grid-cols-2">
            {myAssigned.length === 0 && !isLoading && (
              <p className="text-sm text-slate-400 col-span-2 text-center py-6">
                No requests assigned to you yet.
              </p>
            )}
            {myAssigned.map((row) => (
              <Link
                key={row.id}
                to={`/tasks?q=${encodeURIComponent(row.row_id || row.ticketNumber || row.id || '')}`}
                className="dashboard-task-card"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-semibold text-slate-800 line-clamp-2">
                    {row.improvement_description || row.title || row.row_id || 'Request'}
                  </p>
                  <StatusBadge status={getRequestStatus(row)} />
                </div>
                <p className="text-xs text-slate-500 mt-2 truncate">
                  {getRequestPriority(row)}
                  {getRequestDueDate(row) ? ` · due ${String(getRequestDueDate(row)).slice(0, 10)}` : ''}
                </p>
              </Link>
            ))}
          </div>
        </section>

        <div className="dashboard-panel-narrow space-y-4 lg:space-y-0 lg:contents">
          <section className="dashboard-panel dashboard-panel-narrow">
            <div className="px-5 py-4 border-b border-slate-100">
              <h2 className="text-sm font-bold text-slate-900">Queue health</h2>
              <p className="text-xs text-slate-500 mt-0.5">Solved share of the request queue</p>
            </div>
            <div className="p-5 space-y-4">
              <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full rounded-full bg-amber-500 transition-all"
                  style={{ width: `${solvedPct}%` }}
                />
              </div>
              <p className="text-xs text-slate-500">{tasks.done} of {tasks.total || 0} solved</p>
              <div className="grid grid-cols-2 gap-3 text-center">
                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="text-lg font-bold text-slate-900 tabular-nums">{tasks.scoping}</p>
                  <p className="text-[10px] font-semibold uppercase text-slate-500">Scoping</p>
                </div>
                <div className="rounded-xl bg-red-50 p-3">
                  <p className="text-lg font-bold text-red-800 tabular-nums">{overdueCount}</p>
                  <p className="text-[10px] font-semibold uppercase text-red-600">Overdue</p>
                </div>
              </div>
            </div>
          </section>

          <section className="dashboard-panel dashboard-panel-narrow">
            <div className="px-5 py-4 border-b border-slate-100 flex justify-between items-center">
              <h2 className="text-sm font-bold text-slate-900">High priority</h2>
              <ExclamationTriangleIcon className="h-4 w-4 text-amber-600" />
            </div>
            <div className="p-4 space-y-2">
              {highPriority.length === 0 && (
                <p className="text-sm text-slate-400 text-center py-4">No open high-priority items</p>
              )}
              {highPriority.map((r) => (
                <Link
                  key={r.id}
                  to={`/tasks?q=${encodeURIComponent(r.row_id || r.ticketNumber || '')}`}
                  className="block rounded-lg px-3 py-2.5 hover:bg-amber-50/50 border border-transparent hover:border-amber-100"
                >
                  <p className="text-sm font-semibold text-slate-800 truncate">
                    {r.improvement_description || r.title || r.row_id}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">{getRequestStatus(r)}</p>
                </Link>
              ))}
            </div>
          </section>

          <section className="dashboard-panel dashboard-panel-narrow lg:col-span-4">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">Recent requests</h2>
              <Link to="/tasks" className="text-xs font-semibold text-amber-700">All →</Link>
            </div>
            <div className="p-4 space-y-2">
              {recentTasks.slice(0, 5).map((row) => (
                <Link
                  key={row.id}
                  to={`/tasks?q=${encodeURIComponent(row.row_id || '')}`}
                  className="flex items-center justify-between gap-2 rounded-lg px-2 py-2.5 hover:bg-amber-50/50 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-800 truncate">
                      {row.improvement_description || row.title || row.row_id}
                    </p>
                    <p className="text-[11px] text-slate-400 truncate">
                      {row.requestor || row.requestedBy || '—'}
                    </p>
                  </div>
                  <StatusBadge status={getRequestStatus(row)} />
                </Link>
              ))}
              {!isLoading && recentTasks.length === 0 && (
                <p className="text-sm text-slate-400 text-center py-4">No requests yet</p>
              )}
            </div>
            <div className="border-t border-slate-100 px-5 py-4">
              <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3 flex items-center gap-2">
                <UserGroupIcon className="h-3.5 w-3.5" /> Team
              </h3>
              <div className="flex flex-wrap gap-2">
                {users.map((u) => (
                  <img
                    key={u.id}
                    title={u.displayName || u.email}
                    src={
                      u.photoURL ||
                      `https://ui-avatars.com/api/?name=${encodeURIComponent(u.displayName || u.email || 'U')}&background=d97706&color=fff&size=64`
                    }
                    alt=""
                    className="user-avatar-sm"
                  />
                ))}
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
