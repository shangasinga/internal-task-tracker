import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../../hooks/AuthContext';
import { getRequestStatus, getRequestPriority, getRequestDueDate } from '../../utils/requestUtils';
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
import { usePagedRequests } from '../../hooks/usePagedRequests';
import { countAssigneeHealth } from '../../lib/firestore/requestList';
import { displayText } from '../../utils/displayText';
import { DocumentTextIcon, ExclamationTriangleIcon, PauseCircleIcon } from '@heroicons/react/24/outline';

const ACTION_LABELS = {
  detail: 'View details',
  assign: 'Assign',
  status: 'Update status',
  inquire: 'Add inquiry',
};

function MyWork() {
  const { currentUser } = useAuth();
  const me = (currentUser?.email || '').toLowerCase();
  const [openRow, setOpenRow] = useState(null);
  const [selectedRow, setSelectedRow] = useState(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const [panelSection, setPanelSection] = useState('overview');

  const filters = useMemo(() => ({ view: 'mine', me }), [me]);
  const list = usePagedRequests(filters, { enabled: Boolean(me) });
  const health = useQuery({
    queryKey: ['requestCount', 'health', me],
    queryFn: () => countAssigneeHealth(me),
    enabled: Boolean(me),
    staleTime: 60 * 1000,
  });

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

  const firstShown = list.rows.length ? list.page * list.pageSize + 1 : 0;
  const lastShown = list.page * list.pageSize + list.rows.length;

  return (
    <div className="space-y-6">
      <PageHeader title="My work" subtitle="Requests assigned to you, newest first." />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <MetricCard label="My requests" value={list.total ?? '—'} icon={DocumentTextIcon} accent="sun" loading={list.total == null} />
        <MetricCard label="Overdue" value={health.data?.overdue ?? '—'} icon={ExclamationTriangleIcon} accent="red" loading={health.isLoading} />
        <MetricCard label="Paused" value={health.data?.paused ?? '—'} icon={PauseCircleIcon} accent="amber" loading={health.isLoading} />
      </div>

      <div className="card overflow-hidden">
        <div className="table-toolbar">
          <h2 className="text-base font-semibold text-slate-900">Assigned to me</h2>
        </div>
        {list.error && <p role="alert" className="alert-error m-4">Your requests could not be loaded. Refresh to try again.</p>}
        {list.loading ? (
          <div className="p-6"><SkeletonTable rows={4} cols={5} /></div>
        ) : list.rows.length === 0 ? (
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
                {list.rows.map((row) => {
                  const title = displayText(row.title || row.improvement_description || row.description) || row.ticketNumber || row.id;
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
                        <p className="text-[11px] text-slate-400">
                          {displayText(row.ticketNumber)}{displayText(row.type || row.improvement_type || row.requestType) ? ` · ${displayText(row.type || row.improvement_type || row.requestType)}` : ''}
                        </p>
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
        <div className="table-pagination">
          <p className="text-sm text-slate-500">
            Showing {firstShown}–{lastShown}{list.total != null ? ` of ${list.total}` : ''}
          </p>
          <div className="flex items-center gap-2">
            <button type="button" onClick={list.previous} disabled={!list.hasPrevious || list.fetching} className="btn-secondary py-1.5 px-3 text-xs disabled:opacity-40">
              Previous
            </button>
            <span className="text-xs font-medium text-slate-600 tabular-nums">
              Page {list.page + 1}{list.totalPages ? ` of ${list.totalPages}` : ''}
            </span>
            <button type="button" onClick={list.next} disabled={!list.hasNext || list.fetching} className="btn-secondary py-1.5 px-3 text-xs disabled:opacity-40">
              Next
            </button>
          </div>
        </div>
      </div>

      {panelOpen && selectedRow && (
        <SectionErrorBoundary label="This request" resetKey={selectedRow?.id}>
          <TaskSidePanel
            row={selectedRow}
            onClose={() => setPanelOpen(false)}
            onRefresh={list.refresh}
            initialSection={panelSection}
          />
        </SectionErrorBoundary>
      )}
    </div>
  );
}

export default MyWork;
