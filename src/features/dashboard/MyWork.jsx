import React, { useEffect, useState, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/AuthContext';
import { useProjectPhases } from '../tasks/hooks/useProjectPhases';
import { fetchIntakeTasks } from '../../lib/taskService';
import { getRequestStatus, getRequestPriority, getRequestDueDate } from '../../utils/requestUtils';
import { isOverdue } from '../../utils/dateUtils';
import SkeletonTable from '../../components/SkeletonTable';
import EmptyState from '../../components/EmptyState';
import PageHeader from '../../components/shared/PageHeader';
import MetricCard from '../../components/shared/MetricCard';
import StatusBadge from '../../components/shared/StatusBadge';
import { DocumentTextIcon, QueueListIcon, ExclamationTriangleIcon } from '@heroicons/react/24/outline';

function MyWork() {
  const { currentUser } = useAuth();
  const navigate = useNavigate();
  const [tasks, setTasks] = useState([]);
  const [loadingTasks, setLoadingTasks] = useState(false);
  const { phases: allPhases, isLoading: loadingPhases } = useProjectPhases();

  useEffect(() => {
    if (!currentUser?.email) return;
    const load = async () => {
      setLoadingTasks(true);
      try {
        const all = await fetchIntakeTasks(500);
        const me = currentUser.email.toLowerCase();
        setTasks(
          all.filter((r) => {
            const assigned = (r.assignedTo || r.assigned_to || '').toLowerCase();
            const requestor = (r.requestedBy || r.requestor || '').toLowerCase();
            return assigned.includes(me) || requestor.includes(me);
          })
        );
      } catch (e) {
        console.error(e);
        setTasks([]);
      } finally {
        setLoadingTasks(false);
      }
    };
    load();
  }, [currentUser]);

  const myPhases = useMemo(() => {
    if (!currentUser?.email || !allPhases) return [];
    const me = currentUser.email.toLowerCase();
    return allPhases.filter((p) => {
      const assignees = Array.isArray(p.phaseAssignees) ? p.phaseAssignees : [];
      const addedBy = (p.addedBy || '').toLowerCase();
      return assignees.some((a) => String(a).toLowerCase().includes(me)) || addedBy.includes(me);
    });
  }, [allPhases, currentUser]);

  const overdueCount = tasks.filter((t) => {
    const due = getRequestDueDate(t);
    return due && isOverdue(due) && getRequestStatus(t) !== 'Done';
  }).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="My work"
        subtitle="Your assigned tasks and phases — deadlines first, like Linear’s My issues."
      >
        <Link to="/tasks?q=" className="btn-secondary">Open task queue</Link>
      </PageHeader>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <MetricCard label="My tasks" value={tasks.length} icon={DocumentTextIcon} accent="sun" loading={loadingTasks} />
        <MetricCard label="Overdue" value={overdueCount} icon={ExclamationTriangleIcon} accent="red" loading={loadingTasks} />
        <MetricCard label="My phases" value={myPhases.length} icon={QueueListIcon} accent="amber" loading={loadingPhases} />
      </div>

      <div className="card overflow-hidden">
        <div className="table-toolbar">
          <h2 className="text-base font-semibold text-slate-900">Assigned to me</h2>
        </div>
        {loadingTasks ? (
          <div className="p-6"><SkeletonTable rows={4} cols={5} /></div>
        ) : tasks.length === 0 ? (
          <EmptyState
            title="Nothing assigned"
            description="Tasks assigned to you will appear here."
            actionLabel="Browse all tasks"
            onAction={() => navigate('/tasks')}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Title</th>
                  <th>Status</th>
                  <th>Priority</th>
                  <th>Due</th>
                </tr>
              </thead>
              <tbody>
                {tasks.slice(0, 25).map((row) => {
                  const title = row.title || row.improvement_description || row.row_id || row.id;
                  const due = getRequestDueDate(row);
                  const overdue = due && isOverdue(due) && getRequestStatus(row) !== 'Done';
                  const q = row.row_id || row.title || '';
                  return (
                    <tr
                      key={row.id}
                      className="cursor-pointer"
                      onClick={() => navigate(`/tasks?q=${encodeURIComponent(q)}`)}
                    >
                      <td>
                        <p className="font-semibold text-slate-900 truncate max-w-md">{title}</p>
                        <p className="text-[11px] text-slate-400">{row.type || row.improvement_type || '—'}</p>
                      </td>
                      <td><StatusBadge status={getRequestStatus(row)} /></td>
                      <td><span className="badge-priority capitalize">{getRequestPriority(row)}</span></td>
                      <td>
                        <span className={overdue ? 'text-red-600 font-semibold text-xs' : 'text-slate-600 text-xs'}>
                          {overdue ? 'Overdue' : due ? String(due).slice(0, 10) : '—'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card overflow-hidden">
        <div className="table-toolbar">
          <h2 className="text-base font-semibold text-slate-900">My phases</h2>
          <Link to="/phases" className="text-xs font-semibold text-amber-700">View all</Link>
        </div>
        {loadingPhases ? (
          <div className="p-6"><SkeletonTable rows={3} cols={3} /></div>
        ) : myPhases.length === 0 ? (
          <EmptyState title="No phases" description="Phases assigned to you show up here." />
        ) : (
          <div className="divide-y divide-slate-50">
            {myPhases.slice(0, 10).map((p) => (
              <Link key={p.id} to="/phases" className="flex items-center justify-between px-5 py-3 hover:bg-amber-50/30">
                <div>
                  <p className="text-sm font-semibold text-slate-800">{p.phaseName}</p>
                  <p className="text-[11px] text-slate-400">{p.phaseDueDate || 'No due date'}</p>
                </div>
                <StatusBadge status={p.phaseStatus || 'Open'} />
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default MyWork;
