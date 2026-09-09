import React, { useEffect, useRef, useState } from 'react';
import FilterDropdown from '../../../utils/FilterDropdown';
import { FolderIcon, PencilSquareIcon, QueueListIcon } from '@heroicons/react/24/outline';
import SubTaskDetails from '../components/SubTaskDetails';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '../../../../firebaseConfig';
import { useProjectsMap } from '../../../hooks/useProjectsMap';
import { usePhasesMap } from '../../../hooks/phaseHooks/usePhasesMap';
import EditSubTask from '../components/EditSubTask';
import PageHeader from '../../../components/shared/PageHeader';
import TableToolbar from '../../../components/shared/TableToolbar';
import TablePagination from '../../../components/shared/TablePagination';
import TableRowActions from '../../../components/shared/TableRowActions';
import ModalShell from '../../../components/shared/ModalShell';
import ModalFooter from '../../../components/shared/ModalFooter';
import StatusBadge from '../../../components/shared/StatusBadge';
import SkeletonTable from '../../../components/SkeletonTable';
import EmptyState from '../../../components/EmptyState';

function SubTasks() {
  const [error, setError] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [tasksData, setTasksData] = useState([]);
  const [pageIndex, setPageIndex] = useState(0);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isDetailModalOpen, setIsDetailEditModalOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [filteredPages, setFilteredPages] = useState([]);
  const [task, setTask] = useState({});
  const debouncedRef = useRef(null);
  const PAGE_SIZE = 20;

  const projectsMap = useProjectsMap();
  const phasesMap = usePhasesMap();

  const phasesObj = Object.fromEntries(phasesMap.map((item) => [item.value, item.label]));

  const tableHeaders = [
    'Task Name', 'Priority', 'Project', 'Phase', 'Status', 'Actions',
  ];

  const options = [
    { value: 'All', label: 'All Projects' },
    { value: 'Open', label: 'Open Project' },
    { value: 'Completed', label: 'Completed Project' },
    { value: 'In-Progress', label: 'Project In-Progress' },
    { value: 'In-Review', label: 'Project in Review' },
    { value: 'Archived', label: 'Archived Project' },
  ];

  useEffect(() => {
    let mounted = true;
    const fetchTasksFromCollection = async () => {
      try {
        setIsLoading(true);
        const tasksRef = collection(db, 'phaseTasks');
        const tasksSnapshot = await getDocs(tasksRef);
        if (!mounted) return;
        const data = tasksSnapshot.docs.map((docSnap) => ({
          id: docSnap.id,
          ...docSnap.data(),
        }));
        setTasksData(data);
      } catch (err) {
        setError(true);
        setErrorMsg(err.message || 'Failed loading phase tasks');
      } finally {
        if (mounted) setIsLoading(false);
      }
    };
    fetchTasksFromCollection();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (debouncedRef.current) clearTimeout(debouncedRef.current);
    debouncedRef.current = setTimeout(() => {
      applyFilterAndPaginate();
    }, 300);
  }, [searchTerm, tasksData]);

  const applyFilterAndPaginate = () => {
    const q = (searchTerm || '').trim().toLowerCase();
    const filtered = q
      ? tasksData.filter((t) => (t.taskName || '').trim().toLowerCase().includes(q))
      : tasksData.slice();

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
  const filteredTotal = filteredPages.reduce((sum, page) => sum + page.length, 0);

  const handleEditModal = (t) => {
    setTask(t);
    setIsEditModalOpen(true);
  };

  const handleDetailModal = (t) => {
    setTask(t);
    setIsDetailEditModalOpen(true);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Phase Tasks"
        subtitle="Manage and track all tasks across your project phases."
        actionLabel="New Task"
        actionTo="/new-task"
      />

      {error && <div className="alert-error">{errorMsg}</div>}

      <div className="card overflow-hidden">
        <TableToolbar
          title="All tasks"
          subtitle={`${tasksData.length} total`}
          searchValue={searchTerm}
          onSearchChange={setSearchTerm}
          searchPlaceholder="Search by task name…"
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
                      <EmptyState title="No tasks found" description="Create a task under a project phase." />
                    )}
                  </td>
                </tr>
              ) : (
                currentPage.map((t) => (
                  <tr key={t.id}>
                    <td>
                      <div className="flex items-center gap-2 font-medium text-slate-900">
                        <QueueListIcon className="w-4 h-4 text-amber-600 shrink-0" />
                        {t.taskName}
                      </div>
                    </td>
                    <td><span className="badge-priority">{t.taskPriority || 'Medium'}</span></td>
                    <td>
                      <div className="flex items-center gap-2 text-slate-600">
                        <FolderIcon className="w-4 h-4 text-amber-500 shrink-0" />
                        {projectsMap[t.projectId] || '—'}
                      </div>
                    </td>
                    <td className="text-slate-600">{phasesObj[t.phaseId] || '—'}</td>
                    <td><StatusBadge status={t.taskStatus} /></td>
                    <td className="text-right">
                      <TableRowActions
                        onEdit={() => handleEditModal(t)}
                        onView={() => handleDetailModal(t)}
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
          itemLabel="tasks"
        />
      </div>

      <ModalShell
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        icon={PencilSquareIcon}
        context={task?.id?.slice?.(0, 8)}
        title="Edit work package"
        subtitle={task?.taskName}
        size="xl"
        footer={
          <ModalFooter
            onCancel={() => setIsEditModalOpen(false)}
            submitForm="edit-work-package-form"
            submitLabel="Save changes"
          />
        }
      >
        {task?.id && (
          <EditSubTask
            setIsEditModalOpen={setIsEditModalOpen}
            task={task}
            onSuccess={(updated) => {
              setTasksData((prev) => prev.map((t) => (t.id === updated.id ? { ...t, ...updated } : t)));
              setTask(updated);
            }}
          />
        )}
      </ModalShell>

      <ModalShell
        isOpen={isDetailModalOpen}
        onClose={() => setIsDetailEditModalOpen(false)}
        icon={QueueListIcon}
        context={task?.id?.slice?.(0, 8)}
        title="Work package details"
        subtitle={task?.taskName}
        size="lg"
        footer={
          <ModalFooter
            onCancel={() => setIsDetailEditModalOpen(false)}
            cancelLabel="Close"
          />
        }
      >
        {task?.id && <SubTaskDetails task={task} />}
      </ModalShell>
    </div>
  );
}

export default SubTasks;
