import React, { useState, useEffect, useRef } from 'react';
import FilterDropdown from '../../../utils/FilterDropdown';
import { FolderIcon, PencilSquareIcon, QueueListIcon } from '@heroicons/react/24/outline';
import EditTask from '../components/EditTask';
import TaskDetails from '../components/TaskDetails';
import { useProjectsMap } from '../../../hooks/useProjectsMap';
import SkeletonTable from '../../../components/SkeletonTable';
import EmptyState from '../../../components/EmptyState';
import { useProjectPhases } from '../hooks/useProjectPhases';
import PageHeader from '../../../components/shared/PageHeader';
import TableToolbar from '../../../components/shared/TableToolbar';
import TablePagination from '../../../components/shared/TablePagination';
import TableRowActions from '../../../components/shared/TableRowActions';
import ModalShell from '../../../components/shared/ModalShell';
import ModalFooter from '../../../components/shared/ModalFooter';
import StatusBadge from '../../../components/shared/StatusBadge';

function Tasks() {
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isDetailModalOpen, setIsDetailEditModalOpen] = useState(false);
  const [phases, setPhases] = useState([]);
  const [phase, setPhase] = useState('');
  const [filteredPages, setFilteredPages] = useState([]);
  const [pageIndex, setPageIndex] = useState(0);
  const [searchTerm, setSearchTerm] = useState('');
  const PAGE_SIZE = 20;
  const debouncedRef = useRef(null);

  const tableHeaders = [
    'Phase Name', 'Project Name', 'Phase Priority', 'Phase Due Date', 'Status', 'Actions',
  ];

  const options = [
    { value: 'all', label: 'All Tasks' },
    { value: 'open', label: 'Open Tasks' },
    { value: 'done', label: 'Completed Tasks' },
    { value: 'in-progress', label: 'Tasks In-Progress' },
    { value: 'review', label: 'Tasks in Review' },
    { value: 'backlog', label: 'Backlog Tasks' },
  ];

  const projectsMap = useProjectsMap();
  const { phases: serverPhases, isLoading } = useProjectPhases();

  useEffect(() => {
    setPhases(serverPhases || []);
  }, [serverPhases]);

  useEffect(() => {
    if (debouncedRef.current) clearTimeout(debouncedRef.current);
    debouncedRef.current = setTimeout(() => {
      applyFilterAndPaginate();
    }, 300);
    return () => clearTimeout(debouncedRef.current);
  }, [searchTerm, phases]);

  const applyFilterAndPaginate = () => {
    const q = (searchTerm || '').trim().toLowerCase();
    const filtered = q
      ? phases.filter((p) => (p.phaseName || '').trim().toLowerCase().includes(q))
      : phases.slice();

    const pages = [];
    for (let i = 0; i < filtered.length; i += PAGE_SIZE) {
      pages.push(filtered.slice(i, i + PAGE_SIZE));
    }
    setFilteredPages(pages.length ? pages : [[]]);
    setPageIndex(0);
  };

  const handleNext = () => {
    if (pageIndex < filteredPages.length - 1) setPageIndex((p) => p + 1);
  };
  const handlePrev = () => {
    if (pageIndex > 0) setPageIndex((p) => p - 1);
  };

  const currentPage = filteredPages[pageIndex] ?? [];
  const totalPages = filteredPages.length;
  const colCount = tableHeaders.length;

  const handleEditModal = (ph) => {
    setIsEditModalOpen(true);
    setPhase(ph);
  };

  const handleDetailModal = (ph) => {
    setIsDetailEditModalOpen(true);
    setPhase(ph);
  };

  const filteredTotal = filteredPages.reduce((sum, page) => sum + page.length, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Project Phases"
        subtitle="Manage and track all your project phases in one place."
        actionLabel="New Phase"
        actionTo="/new-phase"
      />

      <div className="card overflow-hidden">
        <TableToolbar
          title="All phases"
          subtitle={`${phases.length} total`}
          searchValue={searchTerm}
          onSearchChange={setSearchTerm}
          searchPlaceholder="Search by phase name…"
        >
          <FilterDropdown options={options} />
        </TableToolbar>
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                {tableHeaders.map((h) => <th key={h}>{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {currentPage.length === 0 ? (
                <tr>
                  <td colSpan={colCount}>
                    {isLoading ? (
                      <SkeletonTable rows={3} cols={colCount} />
                    ) : (
                      <EmptyState title="No phases found" description="Create a new project phase to get started." />
                    )}
                  </td>
                </tr>
              ) : (
                currentPage.map((ph) => (
                  <tr key={ph.id}>
                    <td className="font-medium text-slate-900">{ph.phaseName}</td>
                    <td>
                      <div className="flex items-center gap-2 text-slate-700">
                        <FolderIcon className="text-amber-600 w-4 h-4 shrink-0" />
                        {projectsMap[ph.projectId] || '—'}
                      </div>
                    </td>
                    <td><span className="badge-priority">{ph.phasePriority || 'Medium'}</span></td>
                    <td className="text-slate-600">{ph.phaseDueDate || '—'}</td>
                    <td><StatusBadge status={ph.phaseStatus} /></td>
                    <td className="text-right">
                      <TableRowActions
                        onEdit={() => handleEditModal(ph)}
                        onView={() => handleDetailModal(ph)}
                        editLabel="Update"
                        viewLabel="Details"
                      />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <TablePagination
          pageIndex={pageIndex}
          totalPages={totalPages}
          pageSize={PAGE_SIZE}
          totalItems={filteredTotal}
          currentCount={currentPage.length}
          onPrev={handlePrev}
          onNext={handleNext}
          isLoading={isLoading}
          itemLabel="phases"
        />
      </div>

      <ModalShell
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        icon={PencilSquareIcon}
        context={phase?.id?.slice?.(0, 8)}
        title="Edit phase"
        subtitle={phase?.phaseName}
        size="xl"
        footer={
          <ModalFooter
            onCancel={() => setIsEditModalOpen(false)}
            submitForm="edit-phase-form"
            submitLabel="Save changes"
          />
        }
      >
        {phase && (
          <EditTask
            setIsEditModalOpen={setIsEditModalOpen}
            phase={phase}
            onSuccess={(updated) => {
              setPhases((prev) => prev.map((p) => (p.id === updated.id ? { ...p, ...updated } : p)));
              setPhase(updated);
            }}
          />
        )}
      </ModalShell>

      <ModalShell
        isOpen={isDetailModalOpen}
        onClose={() => setIsDetailEditModalOpen(false)}
        icon={QueueListIcon}
        context={phase?.id?.slice?.(0, 8)}
        title="Phase details"
        subtitle={phase?.phaseName}
        size="xl"
        footer={
          <ModalFooter
            onCancel={() => setIsDetailEditModalOpen(false)}
            cancelLabel="Close"
          />
        }
      >
        {phase && <TaskDetails phase={phase} />}
      </ModalShell>
    </div>
  );
}

export default Tasks;
