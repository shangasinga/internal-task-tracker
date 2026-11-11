import React, { useState, useEffect, useRef, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { useAuth } from "../../../hooks/AuthContext";
import TaskSidePanel from "../components/requestsListComponents/TaskSidePanel";
import { fetchIntakeTasks } from "../../../lib/taskService";
import { fetchRequestsCursorPage, REQUEST_PAGE_SIZE } from "../../../lib/firestore/requestRepository";
import { TASK_STATUSES } from "../../../constants/catalog";
import { statusToDisplay } from "../../../constants/taskConstants";
import SkeletonTable from "../../../components/SkeletonTable";
import EmptyState from "../../../components/EmptyState";
import { assigneeEmail, assigneeLabel, getRequestStatus, getRequestPriority, getRequestDueDate, statusMatchesFilter } from "../../../utils/requestUtils";
import { parseRequestDate, isOverdue } from "../../../utils/dateUtils";
import PageHeader from "../../../components/shared/PageHeader";
import MetricCard from "../../../components/shared/MetricCard";
import StatusBadge from "../../../components/shared/StatusBadge";
import SegmentedTabs from "../../../components/shared/SegmentedTabs";
import { TableActionsMenu } from "../../../components/shared/TableRowActions";
import { DocumentTextIcon, FunnelIcon } from "@heroicons/react/24/outline";
import { displayText } from "../../../utils/displayText";
import SectionErrorBoundary from "../../../components/shared/SectionErrorBoundary";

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

const ACTION_LABELS = {
  detail: "View details",
  assign: "Assign",
  status: "Update status",
  inquire: "Add inquiry",
};

function RequestList() {
  const FILTERS = ["All", ...TASK_STATUSES.map((s) => s.label)];
  const [searchParams, setSearchParams] = useSearchParams();
  const [ openRow, setOpenRow ] = useState(null);
  const [ open, setOpen ] = useState(false);
  const [ panelOpen, setPanelOpen ] = useState(false);
  const [ panelSection, setPanelSection ] = useState('overview');
  const [ selected, setSelected ] = useState("All");
  const [ refreshKey, setRefreshKey ] = useState(0)
  const [ selectedRow, setSelectedRow ] = useState(null)
  const [ requests, setRequests ] = useState([])
  const [ searchItem, setSearchItem ] = useState(searchParams.get('q') || '')
  const classificationFilter = searchParams.get('classification') || ''
  const { currentUser } = useAuth()
  const menuRef = useRef(null);
  const buttonRef = useRef(null);

  const [ currentPage, setCurrentPage ] = useState(1)
  const [ itemsPerPage ] = useState(25)
  const [ loading, setLoading ] = useState(false)
  const [ viewMode, setViewMode ] = useState('all')
  const [ priorityFilter, setPriorityFilter ] = useState('All')

  const bumpRefresh = () => setRefreshKey((k) => k + 1);

  useEffect(() => {
    const fetchRequests = async () => {
      setLoading(true)
      try{
          // Prefer canonical cursor page (Phase 5); fall back to legacy intake fetch.
          let requestData = []
          try {
            const page = await fetchRequestsCursorPage({
              pageSize: Math.max(REQUEST_PAGE_SIZE, itemsPerPage),
              classification: classificationFilter === 'project' ? 'project' : null,
            })
            if (page.source === 'requests' && page.items.length > 0) {
              requestData = page.items
            } else {
              requestData = await fetchIntakeTasks(500)
            }
          } catch {
            requestData = await fetchIntakeTasks(500)
          }
          setRequests(requestData.map((t) => ({
            ...t,
            status: statusToDisplay(t.status),
            request_status: statusToDisplay(t.status),
          })))
      }catch(error){
        console.error("Error fetching tasks:", error)
      }finally{
        setLoading(false)
      }
    }
    fetchRequests()
  }, [refreshKey, classificationFilter, itemsPerPage])

  // ====================== Filtering Based on selected / search / view / priority ==============
  const filteredRequests = useMemo(() => {
    const dataSource = requests.length > 0 ? requests : []
    let filtered = dataSource;

    // My queue: assigned to me or raised by me
    if (viewMode === 'mine' && currentUser?.email) {
      const me = currentUser.email.toLowerCase()
      filtered = filtered.filter((request) => {
        const assigned = assigneeEmail(request.assigned_to || request.assignedTo).toLowerCase()
        const requestor = (request.requestor || request.requestedBy || request.requesterEmail || '').toLowerCase()
        return assigned.includes(me) || requestor.includes(me)
      })
    }

    // Filtering by dropdown status
    if(selected !== 'All'){
      filtered = filtered.filter(request => statusMatchesFilter(request, selected))
    }

    // Filtering by priority
    if (priorityFilter !== 'All') {
      const target = priorityFilter.toLowerCase()
      filtered = filtered.filter((request) =>
        getRequestPriority(request).toLowerCase() === target
      )
    }

    // Classification filter (Projects view → ?classification=project)
    if (classificationFilter === 'project') {
      filtered = filtered.filter((request) => {
        const c = request.classification || request.derivedClassification;
        if (c === 'project') return true;
        const days = Number(request.timeRequirementDays || request.estimated_closure_days || 0);
        return days >= 30 && days <= 90;
      });
    }

    // Filtering by search item
    if(searchItem !== ''){
      const searchLower = searchItem.toLowerCase()

      filtered = filtered.filter(request => {
        const matchesRowId = (request.row_id || request.ticketNumber || request.id || '').toLowerCase().includes(searchLower)
        const matchesTitle = (request.title || request.improvement_description || request.description || '').toLowerCase().includes(searchLower)
        const matchesImprovementType = (request.improvement_type || request.type || request.requestType || '').toLowerCase().includes(searchLower)
        const matchesStatus = getRequestStatus(request).toLowerCase().includes(searchLower)
        const matchesAssignees = assigneeEmail(request.assigned_to || request.assignedTo).toLowerCase().includes(searchLower)
        const matchesPriority = getRequestPriority(request).toLowerCase().includes(searchLower)

        return matchesRowId || matchesTitle || matchesImprovementType || matchesStatus || matchesAssignees || matchesPriority
      })
    }
    return filtered
  }, [requests, selected, searchItem, viewMode, priorityFilter, currentUser, classificationFilter])

  //========================= Analytics Section ===========================
  const analytics = useMemo(() => {
    const total = filteredRequests.length
    const statusCounts = filteredRequests.reduce((acc, request) => {
      const status = request.status || 'Unknown'
      acc[status] = (acc[status] || 0) + 1
      return acc
    }, {})

    // Calculate percentage of each status
    const statusPercentages = {};
    Object.keys(statusCounts).forEach(status => {
      statusPercentages[status] = total > 0 ? ((statusCounts[status] / total) * 100).toFixed(1) : 0;
    })
    return {
      total,
      statusCounts,
      statusPercentages
    }
  }, [filteredRequests])

  //============================= Pagination Logic ===========================

  const indexOfLastItem = currentPage * itemsPerPage
  const indexOfFirstItem = indexOfLastItem - itemsPerPage
  const currentItems = filteredRequests.slice(indexOfFirstItem, indexOfLastItem)

  const totalPages = Math.ceil(filteredRequests.length / itemsPerPage)

  //=========================== Handling page navigation =======================
  const handleNextPage = () => {
    if(currentPage < totalPages){
      setCurrentPage((p) => p + 1)
    }
  }

  const handlePrevPage = () => {
    // only increment as we are not in the first page
    if(currentPage > 1){
      setCurrentPage(currentPage - 1)
    }
  }

  const handlePageClick = (pageNumber) => {
    setCurrentPage(pageNumber)
  }

  // Reset the page to the first page when selected and searchItem changes
  useEffect(() => {
    setCurrentPage(1)
  }, [selected, searchItem])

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
    if (value) setSearchParams({ q: value });
    else setSearchParams({});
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
        actionLabel="Export CSV"
        onAction={() => exportRequestsCsv(filteredRequests)}
      />
      <div className="space-y-6">
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          <MetricCard label="Total" value={analytics.total} icon={DocumentTextIcon} accent="sun" loading={loading} />
          {Object.entries(analytics.statusCounts).map(([status, count]) => (
            <MetricCard
              key={status}
              label={status}
              value={count}
              subtitle={`${analytics.statusPercentages[status]}%`}
              accent="slate"
              loading={loading}
            />
          ))}
        </div>

        <div className="card p-4 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <SegmentedTabs
              tabs={[
                { id: 'all', label: 'All tasks' },
                { id: 'mine', label: 'My queue' },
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
              placeholder="Search title, type, assignee…"
              className="form-input lg:max-w-xs"
            />
          </div>
        </div>

        <div className="card overflow-hidden">
          <div className="table-toolbar">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Task queue</h2>
              <p className="text-xs text-slate-500">{filteredRequests.length} matching · click a row to open the side panel</p>
            </div>
          </div>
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
              {loading ? (
                <tr>
                  <td colSpan={7} className="!p-0">
                    <div className="p-6"><SkeletonTable rows={5} cols={6} /></div>
                  </td>
                </tr>
              ) : currentItems.length === 0 ? (
                <tr>
                  <td colSpan={7} className="!p-0">
                    <EmptyState
                      title="No tasks found"
                      description="Try adjusting filters, or clear search to see the full queue."
                      actionLabel="Clear filters"
                      onAction={() => {
                        setSelected('All');
                        setPriorityFilter('All');
                        onSearchChange('');
                        setViewMode('all');
                      }}
                    />
                  </td>
                </tr>
              ) : (
              currentItems.map((row) => {
                const title =
                  displayText(row.title || row.improvement_description) ||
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
                        {requestCode(row, 8) || '—'}
                      </td>
                      <td className="max-w-[280px]">
                        <p className="font-semibold text-slate-900 truncate">{title}</p>
                        <p className="text-[11px] text-slate-400 truncate mt-0.5">
                          {displayText(row.type || row.improvement_type) || '—'}
                          {displayText(row.department || row.departments) ? ` · ${displayText(row.department || row.departments)}` : ''}
                        </p>
                      </td>
                      <td className="text-slate-600 whitespace-nowrap">
                        {assigneeLabel(row.assignedTo || row.assigned_to)}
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
              Showing {filteredRequests.length === 0 ? 0 : indexOfFirstItem + 1}–{Math.min(indexOfLastItem, filteredRequests.length)} of {filteredRequests.length}
            </p>
            <div className="flex items-center gap-1">
              <button type="button" onClick={handlePrevPage} disabled={currentPage === 1} className="btn-secondary py-1.5 px-3 text-xs disabled:opacity-40">Prev</button>
              {Array.from({ length: Math.min(totalPages, 7) }, (_, i) => i + 1).map((pageNum) => (
                <button
                  key={pageNum}
                  type="button"
                  onClick={() => handlePageClick(pageNum)}
                  className={`min-w-[2rem] py-1.5 px-2 text-xs rounded-lg border ${
                    currentPage === pageNum ? 'bg-slate-900 text-white border-slate-900' : 'btn-secondary'
                  }`}
                >
                  {pageNum}
                </button>
              ))}
              <button type="button" onClick={handleNextPage} disabled={currentPage === totalPages || totalPages === 0} className="btn-secondary py-1.5 px-3 text-xs disabled:opacity-40">Next</button>
            </div>
          </div>
        </div>
      </div>

      {panelOpen && selectedRow && (
        <SectionErrorBoundary label="This request" resetKey={selectedRow.id}>
          <TaskSidePanel
            row={selectedRow}
            onClose={() => setPanelOpen(false)}
            onRefresh={bumpRefresh}
            initialSection={panelSection}
          />
        </SectionErrorBoundary>
      )}
    </div>
  );
}

export default RequestList;
