import React, { useState, useEffect, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { useAuth } from "../../../hooks/AuthContext";
import TaskSidePanel from "../components/requestsListComponents/TaskSidePanel";
import SkeletonTable from "../../../components/SkeletonTable";
import EmptyState from "../../../components/EmptyState";
import { assigneeLabel, getRequestStatus, getRequestPriority, getRequestDueDate, requesterOf } from "../../../utils/requestUtils";
import { parseRequestDate, isOverdue, monthLabel } from "../../../utils/dateUtils";
import PageHeader from "../../../components/shared/PageHeader";
import StatusBadge from "../../../components/shared/StatusBadge";
import SegmentedTabs from "../../../components/shared/SegmentedTabs";
import { TableActionsMenu } from "../../../components/shared/TableRowActions";
import StatusFilterCards from "../components/StatusFilterCards";
import { displayText } from "../../../utils/displayText";
import SectionErrorBoundary from "../../../components/shared/SectionErrorBoundary";
import { usePagedRequests } from "../../../hooks/usePagedRequests";
import { useAppMetrics } from "../../../hooks/useAppMetrics";
import { fetchRequestListPage, searchTerms } from "../../../lib/firestore/requestList";
import { useTeamUsers } from "../../../hooks/useTeamUsers";
import { useDebounced } from "../../../hooks/useDebounced";
import TablePagination from "../../../components/shared/TablePagination";
import CreatedDateControls from "../../../components/shared/CreatedDateControls";
import ModalAlert from "../../../components/shared/ModalAlert";
import BulkActionBar from "../components/requestsListComponents/BulkActionBar";
import { usePermissions } from "../../../hooks/usePermissions";

const STATUS_LABEL = {
  scoping: 'Scoping',
  wip: 'WIP',
  on_hold: 'On Hold',
  solved: 'Solved',
};

function requestCode(row, length) {
  return displayText(row?.row_id || row?.ticketNumber || row?.id).slice(0, length);
}

function csvCell(value) {
  return `"${String(value ?? '').replace(/"/g, '""')}"`;
}

function exportRequestsCsv(rows) {
  const headers = ['Ticket', 'Title', 'Status', 'Priority', 'Assignee', 'Requester', 'Due', 'Days'];
  const lines = rows.map((row) => [
    row.ticketNumber || row.row_id || row.id,
    row.title || row.improvement_description || row.description || '',
    getRequestStatus(row),
    getRequestPriority(row),
    assigneeLabel(row.assigned_to || row.assignedTo),
    row.requesterEmail || row.requestor || row.requestedBy || '',
    String(getRequestDueDate(row) || '').slice(0, 10),
    row.estimated_closure_days || row.timeRequirementDays || '',
  ].map(csvCell).join(','));
  const blob = new Blob([[headers.join(','), ...lines].join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `requests_${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

async function fetchEveryMatch(filters, cap = 2000) {
  const rows = [];
  let cursor = null;
  let hasMore = true;
  while (hasMore && rows.length < cap) {
    const page = await fetchRequestListPage(filters, cursor);
    rows.push(...page.items);
    cursor = page.cursor;
    hasMore = page.hasMore;
  }
  return rows;
}

const ACTION_LABELS = {
  detail: "View details",
  assign: "Assign",
  status: "Update status",
  inquire: "Add inquiry",
};

function RequestList() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [ openRow, setOpenRow ] = useState(null);
  const [ panelOpen, setPanelOpen ] = useState(false);
  const [ panelSection, setPanelSection ] = useState('overview');
  const [ selected, setSelected ] = useState('');
  const [ selectedRow, setSelectedRow ] = useState(null)
  const [ searchItem, setSearchItem ] = useState(searchParams.get('q') || '')
  const [ exporting, setExporting ] = useState(false)
  const classificationFilter = searchParams.get('classification') || ''
  const { currentUser } = useAuth()
  const [ viewMode, setViewMode ] = useState('all')
  const [ priorityFilter, setPriorityFilter ] = useState('All')
  const [ createdMonth, setCreatedMonth ] = useState('')
  const [ sortOrder, setSortOrder ] = useState('desc')
  const debouncedSearch = useDebounced(searchItem, 300)
  const me = (currentUser?.email || '').toLowerCase()

  const team = useTeamUsers({ enabled: viewMode === 'others' })
  const teamEmails = useMemo(
    () => (team.data || []).map((u) => String(u.email || u.id || '').toLowerCase()).filter((e) => e.includes('@')),
    [team.data]
  )
  const teamReady = viewMode !== 'others' || team.isSuccess || team.isError

  const filters = useMemo(() => ({
    view: viewMode,
    me,
    teammates: viewMode === 'others' ? [...teamEmails].sort() : [],
    status: selected,
    priority: priorityFilter === 'All' ? '' : priorityFilter.toLowerCase(),
    classification: classificationFilter === 'project' ? 'project' : '',
    terms: searchTerms(debouncedSearch),
    month: createdMonth,
    sort: sortOrder,
  }), [viewMode, me, teamEmails, selected, priorityFilter, classificationFilter, debouncedSearch, createdMonth, sortOrder])

  const list = usePagedRequests(filters, { enabled: Boolean(me) && teamReady })
  const { canAssignTasks } = usePermissions()
  const [ selectedIds, setSelectedIds ] = useState(() => new Set())
  const [ bulkMessage, setBulkMessage ] = useState(null)
  const selectedRows = list.rows.filter((row) => selectedIds.has(row.id))
  const allOnPageSelected = list.rows.length > 0 && selectedRows.length === list.rows.length

  useEffect(() => {
    setSelectedIds((prev) => {
      const visible = new Set(list.rows.map((row) => row.id))
      const kept = [...prev].filter((id) => visible.has(id))
      return kept.length === prev.size ? prev : new Set(kept)
    })
  }, [list.rows])

  const toggleRow = (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const togglePage = () => {
    setSelectedIds(allOnPageSelected ? new Set() : new Set(list.rows.map((row) => row.id)))
  }

  const handleBulkDone = (summary, result) => {
    setBulkMessage({ type: result.failed.length ? 'error' : 'success', text: summary })
    setSelectedIds(new Set())
    list.refresh()
  }
  const { data: metrics, isLoading: metricsLoading } = useAppMetrics()
  const counts = metrics?.requests || {}

  useEffect(() => {
    const q = searchParams.get('q');
    if (q != null && q !== searchItem) setSearchItem(q);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const baseActions = ["detail", "assign", "inquire", "status"];

  const getRowActions = () => baseActions.map((id) => ACTION_LABELS[id]);

  const actionIdFromLabel = (label) =>
    Object.entries(ACTION_LABELS).find(([, v]) => v === label)?.[0];

  useEffect(() => {
    function onEsc(e) {
      if (e.key === "Escape") {
        setOpenRow(null);
        setPanelOpen(false);
      }
    }
    document.addEventListener("keydown", onEsc);
    return () => document.removeEventListener("keydown", onEsc);
  }, []);

  const openPanel = (row, section = 'overview') => {
    setSelectedRow(row);
    setPanelSection(section);
    setPanelOpen(true);
  };

  const handleModalDisplay = ({ action, row }) => {
    setOpenRow(null);
    setSelectedRow(row);
    const id = actionIdFromLabel(action) || action;
    if (id === "inquire" || action === "make inquiries") openPanel(row, 'messages');
    else if (id === "assign" || action === "assign self") openPanel(row, 'workflow');
    else if (id === "status" || action === "update request status") openPanel(row, 'workflow');
    else if (id === "detail" || action === "request detail") openPanel(row, 'overview');
  };

  const onSearchChange = (value) => {
    setSearchItem(value);
    const next = new URLSearchParams(searchParams);
    if (value) next.set('q', value);
    else next.delete('q');
    setSearchParams(next, { replace: true });
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      exportRequestsCsv(await fetchEveryMatch(filters));
    } catch (err) {
      console.error('Export failed', err);
    } finally {
      setExporting(false);
    }
  };

  const clearFilters = () => {
    setSelected('');
    setPriorityFilter('All');
    setCreatedMonth('');
    setSortOrder('desc');
    onSearchChange('');
    setViewMode('all');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={classificationFilter === 'project' ? 'Project requests' : 'Requests'}
        subtitle={
          classificationFilter === 'project'
            ? 'Filtered to classification Project (30–90 day time requirement).'
            : `Welcome back, ${currentUser?.displayName?.split(' ')[0] || currentUser?.email?.split('@')[0] || 'there'}. Triage automation requests.`
        }
        actionLabel={exporting ? 'Exporting…' : 'Export CSV'}
        onAction={handleExport}
        actionLoading={exporting}
      />
      <div className="space-y-6">
        <div className="card p-4 space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <SegmentedTabs
              tabs={[
                { id: 'all', label: 'All tasks' },
                { id: 'mine', label: 'My queue' },
                { id: 'others', label: 'Handled by others' },
              ]}
              active={viewMode}
              onChange={setViewMode}
            />
            <input
              type="search"
              value={searchItem}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search ticket, requester, system, department…"
              aria-label="Search requests"
              className="form-input sm:max-w-xs"
            />
          </div>
          <div className="flex items-center gap-3 border-t border-slate-100 pt-4">
            <StatusFilterCards
              counts={counts}
              loading={metricsLoading}
              selected={selected}
              onSelect={setSelected}
            />
            <span className="h-5 w-px shrink-0 bg-slate-200" aria-hidden="true" />
            <div role="group" aria-label="Filter by priority" className="inline-flex shrink-0 items-center gap-1.5">
                {['All', 'Critical', 'High', 'Medium', 'Low'].map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPriorityFilter(p)}
                    aria-pressed={priorityFilter === p}
                    className={`inline-flex h-9 items-center rounded-lg border px-2.5 text-xs font-semibold transition-colors ${
                      priorityFilter === p
                        ? 'border-slate-800 bg-slate-800 text-white'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-slate-400'
                    }`}
                  >
                    {p}
                  </button>
                ))}
            </div>
            <span className="h-5 w-px shrink-0 bg-slate-200" aria-hidden="true" />
            <div className="inline-flex shrink-0 items-center gap-2">
              <CreatedDateControls
                month={createdMonth}
                onMonthChange={setCreatedMonth}
                sort={sortOrder}
                onSortChange={setSortOrder}
                dense
              />
            </div>
          </div>
        </div>

        <div className="card overflow-hidden">
          <div className="table-toolbar">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Task queue</h2>
              <p className="text-xs text-slate-500">
                {STATUS_LABEL[selected] || 'All statuses'}
                {' · '}
                {list.total != null ? `${list.total} matching` : 'Counting…'}
                {createdMonth ? ` · created in ${monthLabel(createdMonth)}` : ''} · click a row to open the side panel
                {list.fetching && !list.loading ? ' · updating…' : ''}
              </p>
            </div>
          </div>
          {list.error && (
            <p role="alert" className="alert-error m-4">Requests could not be loaded. Refresh to try again.</p>
          )}
          {bulkMessage && (
            <div className="relative px-4 pt-4">
              <ModalAlert type={bulkMessage.type} message={bulkMessage.text} />
              <button
                type="button"
                onClick={() => setBulkMessage(null)}
                className="absolute right-6 top-6 text-xs font-semibold text-slate-500 hover:text-slate-800"
              >
                Dismiss
              </button>
            </div>
          )}
          <div className="overflow-x-auto">
            <table className="data-table text-sm">
              <thead>
                <tr>
                  {canAssignTasks && (
                    <th className="w-10">
                      <input
                        type="checkbox"
                        className="h-4 w-4 rounded border-slate-300 accent-amber-600"
                        checked={allOnPageSelected}
                        onChange={togglePage}
                        disabled={!list.rows.length}
                        aria-label="Select all requests on this page"
                      />
                    </th>
                  )}
                  <th>ID</th>
                  <th>Title</th>
                  <th>Requester</th>
                  <th>Assignee</th>
                  <th>Status</th>
                  <th>Priority</th>
                  <th>Age</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
              {list.loading ? (
                <tr>
                  <td colSpan={canAssignTasks ? 9 : 8} className="!p-0">
                    <div className="p-6"><SkeletonTable rows={5} cols={6} /></div>
                  </td>
                </tr>
              ) : list.rows.length === 0 ? (
                <tr>
                  <td colSpan={canAssignTasks ? 9 : 8} className="!p-0">
                    <EmptyState
                      title="No tasks found"
                      description="Try adjusting filters, or clear search to see the full queue."
                      actionLabel="Clear filters"
                      onAction={clearFilters}
                    />
                  </td>
                </tr>
              ) : (
              list.rows.map((row) => {
                const title =
                  displayText(row.title || row.improvement_description || row.description) ||
                  `Task ${requestCode(row, 6) || 'request'}`;
                const created =
                  parseRequestDate(row.created_at) ||
                  parseRequestDate(row.createdAt) ||
                  parseRequestDate(row.submittedAt) ||
                  parseRequestDate(row.timestamp);
                const days = created
                  ? Math.max(0, Math.floor((Date.now() - created) / 86400000))
                  : null;
                const dueDate = getRequestDueDate(row);
                const requester = requesterOf(row);
                const overdue =
                  dueDate && isOverdue(dueDate) && getRequestStatus(row) !== 'Done';

                return (
                    <tr
                      key={row.id}
                      className={`cursor-pointer ${selectedIds.has(row.id) ? 'bg-amber-50/60' : ''}`}
                      onClick={() => openPanel(row, 'overview')}
                    >
                      {canAssignTasks && (
                        <td onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            className="h-4 w-4 rounded border-slate-300 accent-amber-600"
                            checked={selectedIds.has(row.id)}
                            onChange={() => toggleRow(row.id)}
                            aria-label={`Select ${requestCode(row, 15) || 'request'}`}
                          />
                        </td>
                      )}
                      <td className="whitespace-nowrap font-mono text-xs text-slate-500">
                        {requestCode(row, 15) || '—'}
                      </td>
                      <td className="max-w-[280px]">
                        <p className="font-semibold text-slate-900 truncate">{title}</p>
                        <p className="text-[11px] text-slate-400 truncate mt-0.5">
                          {displayText(row.type || row.improvement_type || row.requestType) || '—'}
                          {displayText(row.department || row.departments) ? ` · ${displayText(row.department || row.departments)}` : ''}
                        </p>
                      </td>
                      <td className="max-w-[180px]" title={requester.email || requester.name}>
                        <p className="truncate font-medium text-slate-800">{requester.name || '—'}</p>
                        {requester.email && (
                          <p className="truncate text-[11px] text-slate-400 mt-0.5">{requester.email}</p>
                        )}
                      </td>
                      <td className="text-slate-600 whitespace-nowrap">
                        {assigneeLabel(row.assignedTo || row.assigned_to || row.assignment)}
                      </td>
                      <td>
                        <div className="flex flex-col gap-1" onClick={(e) => e.stopPropagation()}>
                          <StatusBadge status={getRequestStatus(row)} />
                          {(row.linkedProjectId || row.projectId) && (
                            <span className="text-[10px] font-semibold text-amber-800 bg-amber-50 px-1.5 py-0.5 rounded w-fit">
                              → Project
                            </span>
                          )}
                        </div>
                      </td>
                      <td>
                        <span className="badge-priority capitalize">{getRequestPriority(row)}</span>
                      </td>
                      <td>
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium ${
                            overdue ? 'bg-red-50 text-red-700' : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {overdue ? 'Overdue' : days != null ? `${days}d` : '—'}
                        </span>
                      </td>
                      <td className="text-right" onClick={(e) => e.stopPropagation()}>
                        <TableActionsMenu
                          isOpen={openRow === row.id}
                          onToggle={() => setOpenRow(openRow === row.id ? null : row.id)}
                          actions={getRowActions(row)}
                          onAction={(action) => handleModalDisplay({ action, row })}
                        />
                      </td>
                    </tr>
                  );
              }))}
            </tbody>
            </table>
          </div>

          <TablePagination pager={list} noun="requests" />
        </div>
      </div>

      {canAssignTasks && (
        <BulkActionBar
          rows={selectedRows}
          actor={me}
          onDone={handleBulkDone}
          onClear={() => setSelectedIds(new Set())}
        />
      )}

      {panelOpen && selectedRow && (
        <SectionErrorBoundary label="This request" resetKey={selectedRow.id}>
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

export default RequestList;
