import React, { useState, useEffect, useRef, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../../../hooks/AuthContext";
import TaskSidePanel from "../components/requestsListComponents/TaskSidePanel";
import { TASK_STATUSES } from "../../../constants/catalog";
import SkeletonTable from "../../../components/SkeletonTable";
import EmptyState from "../../../components/EmptyState";
import { assigneeLabel, getRequestStatus, getRequestPriority, getRequestDueDate } from "../../../utils/requestUtils";
import { parseRequestDate, isOverdue } from "../../../utils/dateUtils";
import PageHeader from "../../../components/shared/PageHeader";
import MetricCard from "../../../components/shared/MetricCard";
import StatusBadge from "../../../components/shared/StatusBadge";
import SegmentedTabs from "../../../components/shared/SegmentedTabs";
import { TableActionsMenu } from "../../../components/shared/TableRowActions";
import { DocumentTextIcon, FunnelIcon } from "@heroicons/react/24/outline";
import { displayText } from "../../../utils/displayText";
import SectionErrorBoundary from "../../../components/shared/SectionErrorBoundary";
import { usePagedRequests } from "../../../hooks/usePagedRequests";
import { useAppMetrics } from "../../../hooks/useAppMetrics";
import { fetchRequestListPage, searchTerms } from "../../../lib/firestore/requestList";
import { fetchAllUsers } from "../../../lib/userService";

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

function useDebounced(value, ms) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return debounced;
}

const ACTION_LABELS = {
  detail: "View details",
  assign: "Assign",
  status: "Update status",
  inquire: "Add inquiry",
};

const FILTERS = ["All", ...TASK_STATUSES.map((s) => s.label)];

function RequestList() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [ openRow, setOpenRow ] = useState(null);
  const [ open, setOpen ] = useState(false);
  const [ panelOpen, setPanelOpen ] = useState(false);
  const [ panelSection, setPanelSection ] = useState('overview');
  const [ selected, setSelected ] = useState("All");
  const [ selectedRow, setSelectedRow ] = useState(null)
  const [ searchItem, setSearchItem ] = useState(searchParams.get('q') || '')
  const [ exporting, setExporting ] = useState(false)
  const classificationFilter = searchParams.get('classification') || ''
  const { currentUser } = useAuth()
  const menuRef = useRef(null);
  const buttonRef = useRef(null);

  const [ viewMode, setViewMode ] = useState('all')
  const [ priorityFilter, setPriorityFilter ] = useState('All')
  const debouncedSearch = useDebounced(searchItem, 300)
  const me = (currentUser?.email || '').toLowerCase()

  const { data: teamEmails = [] } = useQuery({
    queryKey: ['teamEmails'],
    queryFn: async () => (await fetchAllUsers()).map((u) => String(u.email || u.id || '').toLowerCase()).filter((e) => e.includes('@')),
    enabled: viewMode === 'others',
    staleTime: 10 * 60 * 1000,
  })

  const filters = useMemo(() => ({
    view: viewMode,
    me,
    teammates: viewMode === 'others' ? [...teamEmails].sort() : [],
    status: selected === 'All' ? '' : selected,
    priority: priorityFilter === 'All' ? '' : priorityFilter.toLowerCase(),
    classification: classificationFilter === 'project' ? 'project' : '',
    terms: searchTerms(debouncedSearch),
  }), [viewMode, me, teamEmails, selected, priorityFilter, classificationFilter, debouncedSearch])

  const list = usePagedRequests(filters, { enabled: Boolean(me) })
  const { data: metrics, isLoading: metricsLoading } = useAppMetrics()
  const counts = metrics?.requests || {}

  const statCards = [
    { label: 'Scoping', value: counts.scoping },
    { label: 'WIP', value: counts.wip },
    { label: 'On Hold', value: counts.on_hold },
    { label: 'Deferred', value: counts.deferred },
    { label: 'Solved', value: counts.solved },
  ]

  const firstShown = list.rows.length ? list.page * list.pageSize + 1 : 0
  const lastShown = list.page * list.pageSize + list.rows.length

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
    function onDocClick(e) {
      if (
        menuRef.current &&
        !menuRef.current.contains(e.target) &&
        buttonRef.current &&
        !buttonRef.current.contains(e.target)
      ) {
        setOpen(false);
      }
    }
    function onEsc(e) {
      if (e.key === "Escape") {
        setOpen(false);
        setOpenRow(null);
        setPanelOpen(false);
      }
    }
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onEsc);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onEsc);
    };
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

  function handleSelect(value) {
    setSelected(value);
    setOpen(false);
  }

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
    setSelected('All');
    setPriorityFilter('All');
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
        onAction={exporting ? undefined : handleExport}
      />
      <div className="space-y-6">
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          <MetricCard label="All requests" value={counts.total ?? '—'} icon={DocumentTextIcon} accent="sun" loading={metricsLoading} />
          {statCards.map((card) => (
            <MetricCard
              key={card.label}
              label={card.label}
              value={card.value ?? 0}
              subtitle={counts.total ? `${((Number(card.value || 0) / counts.total) * 100).toFixed(1)}%` : undefined}
              accent="slate"
              loading={metricsLoading}
            />
          ))}
        </div>

        <div className="card p-4 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <SegmentedTabs
              tabs={[
                { id: 'all', label: 'All tasks' },
                { id: 'mine', label: 'My queue' },
                { id: 'others', label: 'Handled by others' },
              ]}
              active={viewMode}
              onChange={setViewMode}
            />
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <button
                  ref={buttonRef}
                  onClick={() => setOpen((v) => !v)}
                  className="btn-secondary py-2 gap-2"
                >
                  <FunnelIcon className="h-4 w-4 text-amber-600" />
                  Status: {selected}
                </button>
                <div
                  ref={menuRef}
                  className={`absolute left-0 mt-2 w-48 rounded-xl bg-white border border-slate-200 shadow-lg z-50 py-1 ${
                    open ? 'block' : 'hidden'
                  }`}
                >
                  {FILTERS.map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => handleSelect(f)}
                      className={`w-full text-left px-3 py-2 text-sm ${
                        selected === f ? 'bg-amber-50 text-amber-900 font-semibold' : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>
              {['All', 'Critical', 'High', 'Medium', 'Low'].map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPriorityFilter(p)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors ${
                    priorityFilter === p
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-600 border-slate-200 hover:border-amber-300'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
            <input
              type="search"
              value={searchItem}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search ticket, title, system, person…"
              aria-label="Search requests"
              className="form-input lg:max-w-xs"
            />
          </div>
        </div>

        <div className="card overflow-hidden">
          <div className="table-toolbar">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Task queue</h2>
              <p className="text-xs text-slate-500">
                {list.total != null ? `${list.total} matching` : 'Counting…'} · click a row to open the side panel
                {list.fetching && !list.loading ? ' · updating…' : ''}
              </p>
            </div>
          </div>
          {list.error && (
            <p role="alert" className="alert-error m-4">Requests could not be loaded. Refresh to try again.</p>
          )}
          <div className="overflow-x-auto">
            <table className="data-table text-sm">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Title</th>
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
                  <td colSpan={7} className="!p-0">
                    <div className="p-6"><SkeletonTable rows={5} cols={6} /></div>
                  </td>
                </tr>
              ) : list.rows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="!p-0">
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
                const overdue =
                  dueDate && isOverdue(dueDate) && getRequestStatus(row) !== 'Done';

                return (
                    <tr
                      key={row.id}
                      className="cursor-pointer"
                      onClick={() => openPanel(row, 'overview')}
                    >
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

          <div className="table-pagination">
            <p className="text-sm text-slate-500">
              Showing {firstShown}–{lastShown}
              {list.total != null ? ` of ${list.total}` : ''}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={list.previous}
                disabled={!list.hasPrevious || list.fetching}
                className="btn-secondary py-1.5 px-3 text-xs disabled:opacity-40"
              >
                Previous
              </button>
              <span className="text-xs font-medium text-slate-600 tabular-nums" aria-live="polite">
                Page {list.page + 1}{list.totalPages ? ` of ${list.totalPages}` : ''}
              </span>
              <button
                type="button"
                onClick={list.next}
                disabled={!list.hasNext || list.fetching}
                className="btn-secondary py-1.5 px-3 text-xs disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      </div>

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
