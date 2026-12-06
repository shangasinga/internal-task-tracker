import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../../hooks/AuthContext';
import { getRequestStatus, getRequestPriority, getRequestDueDate } from '../../utils/requestUtils';
import { monthLabel } from '../../utils/dateUtils';
import CreatedDateControls from '../../components/shared/CreatedDateControls';
import { groupByUrgency } from './myWorkGroups';
import SkeletonTable from '../../components/SkeletonTable';
import EmptyState from '../../components/EmptyState';
import PageHeader from '../../components/shared/PageHeader';
import MetricCard from '../../components/shared/MetricCard';
import StatusBadge from '../../components/shared/StatusBadge';
import { TableActionsMenu } from '../../components/shared/TableRowActions';
import TaskSidePanel from '../requests/components/requestsListComponents/TaskSidePanel';
import SectionErrorBoundary from '../../components/shared/SectionErrorBoundary';
import { usePagedRequests } from '../../hooks/usePagedRequests';
import { countAssigneeHealth, searchTerms } from '../../lib/firestore/requestList';
import { displayText } from '../../utils/displayText';
import TablePagination from '../../components/shared/TablePagination';
import { useDebounced } from '../../hooks/useDebounced';
import { DocumentTextIcon, ExclamationTriangleIcon, MagnifyingGlassIcon, PauseCircleIcon } from '@heroicons/react/24/outline';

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

  const [search, setSearch] = useState('');
  const [createdMonth, setCreatedMonth] = useState('');
  const [sortOrder, setSortOrder] = useState('desc');
  const debouncedSearch = useDebounced(search, 300);
  const filters = useMemo(
    () => ({ view: 'mine', me, terms: searchTerms(debouncedSearch), month: createdMonth, sort: sortOrder }),
    [me, debouncedSearch, createdMonth, sortOrder]
  );
  const filtered = Boolean(debouncedSearch || createdMonth);
  const list = usePagedRequests(filters, { enabled: Boolean(me) });
  const groups = useMemo(() => groupByUrgency(list.rows), [list.rows]);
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

  return (
    <div className="space-y-6">
      <PageHeader title="My work" subtitle="Requests assigned to you, grouped by what needs attention first." />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <MetricCard label="My requests" value={list.total ?? '—'} icon={DocumentTextIcon} accent="sun" loading={list.total == null} />
        <MetricCard label="Overdue" value={health.data?.overdue ?? '—'} icon={ExclamationTriangleIcon} accent="red" loading={health.isLoading} />
        <MetricCard label="Paused" value={health.data?.paused ?? '—'} icon={PauseCircleIcon} accent="amber" loading={health.isLoading} />
      </div>

      <div className="card overflow-hidden">
        <div className="table-toolbar flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Assigned to me</h2>
            <p className="text-xs text-slate-500">
              {createdMonth ? `Created in ${monthLabel(createdMonth)}` : 'Grouped by due date'}
              {list.total > list.rows.length ? ' · groups cover this page' : ''}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <CreatedDateControls
              month={createdMonth}
              onMonthChange={setCreatedMonth}
              sort={sortOrder}
              onSortChange={setSortOrder}
            />
            <div className="relative w-full sm:w-64">
              <MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search ticket, requester, system, department…"
                aria-label="Search my requests"
                className="form-input h-9 !py-0 !pl-10 !text-sm"
              />
            </div>
          </div>
        </div>
        {list.error && <p role="alert" className="alert-error m-4">Your requests could not be loaded. Refresh to try again.</p>}
        {list.loading ? (
          <div className="p-6"><SkeletonTable rows={4} cols={5} /></div>
        ) : list.rows.length === 0 ? (
          <EmptyState
            title={filtered ? 'No matches' : 'Nothing assigned'}
            description={
              filtered
                ? 'Try another month, a ticket number, or a different word.'
                : 'Requests assigned to you will appear here.'
            }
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
              {groups.map((group) => (
              <tbody key={group.id}>
                <tr className="bg-slate-50/70">
                  <th colSpan={5} scope="rowgroup" className={`!py-2 text-left text-xs font-semibold ${group.tone}`}>
                    {group.label} <span className="font-normal text-slate-400">· {group.rows.length}</span>
                  </th>
                </tr>
                {group.rows.map((row) => {
                  const title = displayText(row.title || row.improvement_description || row.description) || row.ticketNumber || row.id;
                  const due = getRequestDueDate(row);
                  const overdue = group.id === 'overdue';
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
                          {overdue ? `Overdue · ${due}` : due || '—'}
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
              ))}
            </table>
          </div>
        )}
        <TablePagination pager={list} noun="requests" />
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
