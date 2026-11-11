import React, { useEffect, useState } from 'react';
import { useAuth } from '../../hooks/AuthContext';
import { fetchIntakeTasks } from '../../lib/taskService';
import { assigneeEmail, getRequestStatus, getRequestPriority, getRequestDueDate } from '../../utils/requestUtils';
import { isOverdue } from '../../utils/dateUtils';
import { normalizeRequestStatus } from '../../constants/taskConstants';
import SkeletonTable from '../../components/SkeletonTable';
import EmptyState from '../../components/EmptyState';
import PageHeader from '../../components/shared/PageHeader';
import MetricCard from '../../components/shared/MetricCard';
import StatusBadge from '../../components/shared/StatusBadge';
import { TableActionsMenu } from '../../components/shared/TableRowActions';
import TaskSidePanel from '../requests/components/requestsListComponents/TaskSidePanel';
import SectionErrorBoundary from '../../components/shared/SectionErrorBoundary';
import { DocumentTextIcon, ExclamationTriangleIcon, PauseCircleIcon } from '@heroicons/react/24/outline';

const ACTION_LABELS = {
  detail: 'View details',
  assign: 'Assign',
  status: 'Update status',
  inquire: 'Add inquiry',
};

function MyWork() {
  const { currentUser } = useAuth();
  const [tasks, setTasks] = useState([]);
  const [loadingTasks, setLoadingTasks] = useState(false);
  const [openRow, setOpenRow] = useState(null);
  const [selectedRow, setSelectedRow] = useState(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const [panelSection, setPanelSection] = useState('overview');
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    if (!currentUser?.email) return;
    const load = async () => {
      setLoadingTasks(true);
      try {
        const all = await fetchIntakeTasks(500);
        const me = currentUser.email.toLowerCase();
        setTasks(
          all.filter((r) => {
            const assigned = assigneeEmail(r.assignedTo || r.assigned_to).toLowerCase();
            const requestor = assigneeEmail(r.requestedBy || r.requestor || r.requesterEmail).toLowerCase();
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
  }, [currentUser, refreshKey]);

  const overdueCount = tasks.filter((t) => {
    const s = normalizeRequestStatus(t.status);
    if (s === 'solved' || s === 'on_hold' || s === 'deferred' || s === 'closed') return false;
    const due = getRequestDueDate(t);
    return due && isOverdue(due);
  }).length;

  const pausedCount = tasks.filter((t) => {
    const s = normalizeRequestStatus(t.status);
    return s === 'on_hold' || s === 'deferred';
  }).length;

  const openPanel = (row, section) => {
    setSelectedRow(row);
    setPanelSection(section);
    setPanelOpen(true);
    setOpenRow(null);
  };

  const handleAction = (action, row) => {
    setSelectedRow(row);
    setOpenRow(null);
    if (action === ACTION_LABELS.inquire) {
      openPanel(row, 'messages');
      return;
    }
    if (action === ACTION_LABELS.assign || action === ACTION_LABELS.status) {
      openPanel(row, 'workflow');
      return;
    }
    openPanel(row, 'overview');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="My work"
        subtitle="Requests assigned to you or raised by you — deadlines first."
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <MetricCard label="My requests" value={tasks.length} icon={DocumentTextIcon} accent="sun" loading={loadingTasks} />
        <MetricCard label="Overdue" value={overdueCount} icon={ExclamationTriangleIcon} accent="red" loading={loadingTasks} />
        <MetricCard label="Paused" value={pausedCount} icon={PauseCircleIcon} accent="amber" loading={loadingTasks} />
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
            description="Requests assigned to you will appear here."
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
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {tasks.slice(0, 25).map((row) => {
                  const title = row.title || row.improvement_description || row.row_id || row.id;
                  const due = getRequestDueDate(row);
                  const s = normalizeRequestStatus(row.status);
                  const overdue =
                    due &&
                    isOverdue(due) &&
                    s !== 'solved' &&
                    s !== 'on_hold' &&
                    s !== 'deferred' &&
                    s !== 'closed';
                  return (
                    <tr
                      key={row.id}
                      className="cursor-pointer"
                      onClick={() => openPanel(row, 'overview')}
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
                      <td className="text-right" onClick={(e) => e.stopPropagation()}>
                        <TableActionsMenu
                          isOpen={openRow === row.id}
                          onToggle={() => setOpenRow(openRow === row.id ? null : row.id)}
                          actions={Object.values(ACTION_LABELS)}
                          onAction={(action) => handleAction(action, row)}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {panelOpen && selectedRow && (
        <SectionErrorBoundary label="This request" resetKey={selectedRow?.id}>
          <TaskSidePanel
            row={selectedRow}
            onClose={() => setPanelOpen(false)}
            onRefresh={() => setRefreshKey((k) => k + 1)}
            initialSection={panelSection}
          />
        </SectionErrorBoundary>
      )}
    </div>
  );
}

export default MyWork;
