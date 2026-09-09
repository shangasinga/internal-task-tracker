import {
  CheckCircleIcon,
  ExclamationTriangleIcon,
  UserGroupIcon,
  RectangleStackIcon,
  ClipboardDocumentListIcon,
  ArrowRightIcon,
  SparklesIcon,
  BoltIcon,
  Squares2X2Icon,
} from '@heroicons/react/24/outline';
import { useQuery } from '@tanstack/react-query';
import { collection, getDocs, limit, query, orderBy } from 'firebase/firestore';
import { db } from '../../../firebaseConfig';
import { isOverdue } from '../../utils/dateUtils';
import { getRequestDueDate, getRequestStatus } from '../../utils/requestUtils';
import StatusBadge from '../../components/shared/StatusBadge';
import { useAppMetrics } from '../../hooks/useAppMetrics';
import { useAuth } from '../../hooks/AuthContext';
import { usePermissions } from '../../hooks/usePermissions';
import { Link } from 'react-router-dom';
import { fetchRecentRequests } from '../../lib/firestore/api';
import {
  fetchRecentWorkPackages,
  fetchMyWorkPackages,
} from '../../lib/projectDelivery';
import { isWpDone, normalizeWpStatus } from '../../constants/workPackageConstants';
import PhaseProgressBar from '../projects/components/PhaseProgressBar';

function getGreeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

const Dashboard = () => {
  const { currentUser } = useAuth();
  const { canConvertToProject } = usePermissions();
  const { data: appMetrics, isLoading: metricsLoading } = useAppMetrics();
  const firstName = currentUser?.displayName?.split(' ')[0] || currentUser?.email?.split('@')[0];

  const { data: users = [], isLoading: usersLoading } = useQuery({
    queryKey: ['dashboardUsers'],
    queryFn: async () => {
      const snap = await getDocs(query(collection(db, 'users'), limit(12)));
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    },
    staleTime: 10 * 60 * 1000,
  });

  const { data: recentTasks = [], isLoading: tasksLoading } = useQuery({
    queryKey: ['recentTasks'],
    queryFn: () => fetchRecentRequests(6),
    staleTime: 5 * 60 * 1000,
  });

  const { data: recentProjects = [], isLoading: projectsLoading } = useQuery({
    queryKey: ['recentProjectsHub'],
    queryFn: async () => {
      try {
        const snap = await getDocs(
          query(collection(db, 'projects'), orderBy('createdAt', 'desc'), limit(6))
        );
        return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      } catch {
        const snap = await getDocs(query(collection(db, 'projects'), limit(6)));
        return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      }
    },
    staleTime: 5 * 60 * 1000,
  });

  const { data: recentWps = [], isLoading: wpsLoading } = useQuery({
    queryKey: ['recentWorkPackages'],
    queryFn: () => fetchRecentWorkPackages(10),
    staleTime: 5 * 60 * 1000,
  });

  const { data: myWps = [] } = useQuery({
    queryKey: ['myWorkPackages', currentUser?.email],
    queryFn: () => fetchMyWorkPackages(currentUser?.email, 8),
    enabled: !!currentUser?.email,
    staleTime: 5 * 60 * 1000,
  });

  const isLoading = metricsLoading || usersLoading || tasksLoading || projectsLoading || wpsLoading;

  const projects = {
    total: appMetrics?.projects?.total ?? 0,
    completed: appMetrics?.projects?.completed ?? 0,
    inProgress: appMetrics?.projects?.inProgress ?? 0,
    overdue: appMetrics?.projects?.overdue ?? 0,
  };

  const tasks = {
    total: appMetrics?.requests?.total ?? 0,
    done: appMetrics?.requests?.complete ?? 0,
    inProgress: appMetrics?.requests?.wip ?? 0,
    overdue: appMetrics?.requests?.overdue ?? 0,
  };

  const wpDone = recentWps.filter((w) => isWpDone(w.status)).length;
  const wpOpen = recentWps.filter((w) => !isWpDone(w.status)).length;
  const wpOverdue = recentWps.filter((w) => {
    if (!w.dueDate || isWpDone(w.status)) return false;
    return isOverdue(w.dueDate);
  }).length;

  const attentionCount = (tasks.overdue || 0) + (projects.overdue || 0) + wpOverdue;
  const deliveryPct =
    recentWps.length > 0 ? Math.round((wpDone / recentWps.length) * 100) : 0;

  const atRiskProjects = recentProjects.filter((p) => {
    const status = (p.projectStatus || '').toLowerCase();
    if (status === 'completed' || status === 'archived') return false;
    return p.projectDueDate && isOverdue(p.projectDueDate);
  });

  return (
    <div className="space-y-6">
      <div className="dashboard-bento">
        <div className="dashboard-hero px-6 py-7 sm:px-8 sm:py-9">
          <div className="absolute inset-0 opacity-30 bg-[radial-gradient(600px_280px_at_100%_0%,rgba(251,191,36,0.5),transparent)] pointer-events-none" />
          <div className="relative">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-amber-300/90 flex items-center gap-2">
              <SparklesIcon className="h-4 w-4" />
              Delivery workspace
            </p>
            <h1 className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight">
              {getGreeting()}{firstName ? `, ${firstName}` : ''}
            </h1>
            <p className="mt-2 text-sm text-slate-300 max-w-lg leading-relaxed">
              {projects.inProgress} projects in flight · {wpOpen} open work packages ·{' '}
              {tasks.total} intake items in queue.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                to="/tasks"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 transition-colors"
              >
                <BoltIcon className="h-4 w-4" />
                Triage intake
              </Link>
              <Link
                to="/projects"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold bg-white/10 hover:bg-white/15 border border-white/15 transition-colors"
              >
                Projects <ArrowRightIcon className="h-4 w-4" />
              </Link>
              {canConvertToProject && (
                <Link
                  to="/new-project"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold bg-white/10 hover:bg-white/15 border border-white/15 transition-colors"
                >
                  New project
                </Link>
              )}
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
              Overdue intake, projects & work packages
            </p>
          </div>
          <Link to="/my-work" className="mt-4 text-sm font-semibold text-red-700 hover:text-red-800 inline-flex items-center gap-1">
            My work <ArrowRightIcon className="h-4 w-4" />
          </Link>
        </div>

        <div className="dashboard-stat-strip">
          {[
            { label: 'Intake', value: tasks.total, sub: `${tasks.done} done`, icon: ClipboardDocumentListIcon, to: '/tasks' },
            { label: 'Work packages', value: recentWps.length, sub: `${wpDone} complete`, icon: Squares2X2Icon, to: '/project-tasks' },
            { label: 'Projects', value: projects.total, sub: `${projects.inProgress} active`, icon: RectangleStackIcon, to: '/projects' },
            { label: 'Completed', value: projects.completed, sub: 'projects', icon: CheckCircleIcon, to: '/projects' },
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

        {/* My work packages */}
        <section className="dashboard-panel dashboard-panel-wide">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900">My work packages</h2>
              <p className="text-xs text-slate-500 mt-0.5">Assigned delivery tasks across projects</p>
            </div>
            <Link to="/my-work" className="text-xs font-semibold text-amber-700 hover:text-amber-800">
              My work →
            </Link>
          </div>
          <div className="p-5 grid gap-3 sm:grid-cols-2">
            {myWps.length === 0 && !isLoading && (
              <p className="text-sm text-slate-400 col-span-2 text-center py-6">
                No work packages assigned to you yet.
              </p>
            )}
            {myWps.map((wp) => (
              <Link
                key={wp.id}
                to={wp.projectId ? `/projects/${wp.projectId}?tab=board` : '/project-tasks'}
                className="dashboard-task-card"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-semibold text-slate-800 line-clamp-2">{wp.title}</p>
                  <StatusBadge status={normalizeWpStatus(wp.status)} />
                </div>
                <p className="text-xs text-slate-500 mt-2 truncate">
                  {wp.type} · {wp.priority}
                  {wp.dueDate ? ` · due ${String(wp.dueDate).slice(0, 10)}` : ''}
                </p>
              </Link>
            ))}
          </div>
        </section>

        <div className="dashboard-panel-narrow space-y-4 lg:space-y-0 lg:contents">
          <section className="dashboard-panel dashboard-panel-narrow">
            <div className="px-5 py-4 border-b border-slate-100">
              <h2 className="text-sm font-bold text-slate-900">Delivery progress</h2>
              <p className="text-xs text-slate-500 mt-0.5">Recent work packages sample</p>
            </div>
            <div className="p-5 space-y-4">
              <PhaseProgressBar percent={deliveryPct} label={`${wpDone} of ${recentWps.length || 0} complete`} />
              <div className="grid grid-cols-2 gap-3 text-center">
                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="text-lg font-bold text-slate-900 tabular-nums">{wpOpen}</p>
                  <p className="text-[10px] font-semibold uppercase text-slate-500">Open</p>
                </div>
                <div className="rounded-xl bg-red-50 p-3">
                  <p className="text-lg font-bold text-red-800 tabular-nums">{wpOverdue}</p>
                  <p className="text-[10px] font-semibold uppercase text-red-600">Overdue</p>
                </div>
              </div>
            </div>
          </section>

          <section className="dashboard-panel dashboard-panel-narrow">
            <div className="px-5 py-4 border-b border-slate-100 flex justify-between items-center">
              <h2 className="text-sm font-bold text-slate-900">Projects at risk</h2>
              <ExclamationTriangleIcon className="h-4 w-4 text-amber-600" />
            </div>
            <div className="p-4 space-y-2">
              {atRiskProjects.length === 0 && (
                <p className="text-sm text-slate-400 text-center py-4">No overdue active projects</p>
              )}
              {atRiskProjects.map((p) => (
                <Link
                  key={p.id}
                  to={`/projects/${p.id}`}
                  className="block rounded-lg px-3 py-2.5 hover:bg-amber-50/50 border border-transparent hover:border-amber-100"
                >
                  <p className="text-sm font-semibold text-slate-800 truncate">{p.projectName}</p>
                  <p className="text-[11px] text-red-600 mt-0.5">Due {p.projectDueDate}</p>
                </Link>
              ))}
            </div>
          </section>

          <section className="dashboard-panel dashboard-panel-narrow lg:col-span-4">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">Active projects</h2>
              <Link to="/projects" className="text-xs font-semibold text-amber-700">All →</Link>
            </div>
            <div className="p-4 space-y-2">
              {recentProjects.slice(0, 5).map((p) => (
                <Link
                  key={p.id}
                  to={`/projects/${p.id}`}
                  className="flex items-center justify-between gap-2 rounded-lg px-2 py-2.5 hover:bg-amber-50/50 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-800 truncate">{p.projectName}</p>
                    <p className="text-[11px] text-slate-400 truncate">
                      {Array.isArray(p.projectLeads) ? p.projectLeads[0] : p.projectLeads || '—'}
                    </p>
                  </div>
                  <StatusBadge status={p.projectStatus || 'Open'} />
                </Link>
              ))}
              {!isLoading && recentProjects.length === 0 && (
                <p className="text-sm text-slate-400 text-center py-4">No projects yet</p>
              )}
            </div>
            <div className="border-t border-slate-100 px-5 py-4">
              <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3">Intake pulse</h3>
              <div className="space-y-2">
                {recentTasks.slice(0, 4).map((row) => (
                  <Link
                    key={row.id}
                    to={`/tasks?q=${encodeURIComponent(row.row_id || '')}`}
                    className="flex items-center justify-between gap-2 text-sm"
                  >
                    <span className="truncate text-slate-700 font-medium">
                      {row.improvement_description || row.title || row.row_id}
                    </span>
                    <StatusBadge status={getRequestStatus(row)} />
                  </Link>
                ))}
              </div>
            </div>
            <div className="border-t border-slate-100 px-5 py-4">
              <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3 flex items-center gap-2">
                <UserGroupIcon className="h-3.5 w-3.5" /> Team
              </h3>
              <div className="flex flex-wrap gap-2">
                {users.slice(0, 8).map((u) => (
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
