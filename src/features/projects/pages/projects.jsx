import React, { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import FilterDropdown from '../../../utils/FilterDropdown';
import { FolderIcon, PencilSquareIcon, UserGroupIcon } from '@heroicons/react/24/outline';
import EditProject from '../components/EditProject';
import { collection, doc, getDocs, orderBy, query, writeBatch, serverTimestamp } from 'firebase/firestore';
import { db } from '../../../../firebaseConfig';
import { bumpAppMetrics, projectStatusDeltas } from '../../../lib/firestore/metrics';
import PageHeader from '../../../components/shared/PageHeader';
import ConfirmDialog from '../../../components/shared/ConfirmDialog';
import TableToolbar from '../../../components/shared/TableToolbar';
import TablePagination from '../../../components/shared/TablePagination';
import { TableActionsMenu } from '../../../components/shared/TableRowActions';
import ModalShell from '../../../components/shared/ModalShell';
import ModalFooter from '../../../components/shared/ModalFooter';
import StatusBadge from '../../../components/shared/StatusBadge';
import SkeletonTable from '../../../components/SkeletonTable';
import EmptyState from '../../../components/EmptyState';


function Projects() {
    const navigate = useNavigate();
    const [ isEditModalOpen, setIsEditModalOpen ] = useState(false)
    const [ projects, setProjects ] = useState([]);
    const [ project, setProject ] = useState(null);
    const [ isLoading, setIsLoading ] = useState(false);
    const [ filteredPages, setFilteredPages ] = useState([]);
    const [ pageIndex, setPageIndex ] = useState(0);

    const [ searchTerm, setSearchTerm ] = useState('');
    const [ statusFilter, setStatusFilter ] = useState('All');
    const [ openRow, setOpenRow ] = useState(null);
    const [ archiveTarget, setArchiveTarget ] = useState(null);
    const [ isArchiving, setIsArchiving ] = useState(false);
    const PAGE_SIZE = 25;
    const debouncedRef = useRef(null);

    const tableHeaders  = [
      'Project Lead',
      'Project Name',
      'Type',
      'Project Priority',
      'Project Team',
      'Start Date',
      'Due Date',
      'Status',
      'Actions'
    ]
  
    useEffect(() => {
      let mounted = true;
      const fetchProjectsFromCollection = async () => {
        try{
          setIsLoading(true);
          const projectsRef = collection(db, 'projects');
          const q = query(projectsRef, orderBy('createdAt', 'desc'))
          const projectsSnapshot = await getDocs(q);
          if(!mounted) return;
          const projectsDocs = projectsSnapshot.docs.map(snapDoc => ({
            id: snapDoc.id, ...snapDoc.data()
          }))
          setProjects(projectsDocs)
        } catch(error){
          console.log(error.message || 'Failed loading projects')
          setProjects([])
        }finally{
          if(mounted) setIsLoading(false)
        }
      }
      fetchProjectsFromCollection()
      return () => {
        mounted = false
      }
    }, [])

    useEffect(() => {
      if(debouncedRef.current) clearTimeout(debouncedRef.current);
      debouncedRef.current = setTimeout(() => {
        applyFilterAndPaginate();
      }, 300);
      return () => clearTimeout(debouncedRef.current);
    }, [searchTerm, projects, statusFilter])

    const applyFilterAndPaginate = () => {
      const q = (searchTerm || '').trim().toLowerCase();
      const filteredByStatus = statusFilter === 'All'
        ? projects.slice()
        : projects.filter((p) =>
            (p.projectStatus || '').toLowerCase() === statusFilter.toLowerCase()
          );

      const filtered = q
        ? filteredByStatus.filter((p) =>
            (p.projectName || '').trim().toLowerCase().includes(q)
          )
        : filteredByStatus;

      const pages = [];
      for(let i = 0; i < filtered.length; i+= PAGE_SIZE){
        pages.push(filtered.slice(i, i + PAGE_SIZE))
      }
      setFilteredPages( pages.length ? pages : [[]])
      setPageIndex(0);
    }

    const handleNext = () => {
      if (pageIndex < filteredPages.length - 1) setPageIndex((p) => p + 1);
    };
    const handlePrev = () => {
      if (pageIndex > 0) setPageIndex((p) => p - 1);
    };

    const currentPage = filteredPages[pageIndex] ?? [];
    const totalPages = filteredPages.length;
    const colCount = tableHeaders.length;

    const options = [
        { value: 'All',   label: 'All Projects' },
        { value: 'Open',  label: 'Open Project' },
        { value: 'Completed',  label: 'Completed Project' }, 
        { value: 'In-Progress',  label: 'Project In-Progress' },
        { value: 'In-Review',  label: 'Project in Review' },
        { value: 'Archived',  label: 'Archived Project' },
      ]

      const handleFilter = (value) => {
        setStatusFilter(value);
        setPageIndex(0);
      }

      const filteredTotal = filteredPages.reduce((sum, page) => sum + page.length, 0);

      const handleEditModal = (proj) => {
        setIsEditModalOpen(true)
        setProject(proj)
      }

      const openHub = (proj) => {
        navigate(`/projects/${proj.id}`)
      }

      const handleArchive = async (proj) => {
        setIsArchiving(true);
        try {
          const prevStatus = proj.projectStatus;
          const batch = writeBatch(db);
          batch.update(doc(db, 'projects', proj.id), {
            projectStatus: 'Archived',
            updatedAt: serverTimestamp(),
          });
          bumpAppMetrics(batch, projectStatusDeltas(prevStatus, 'Archived'));
          await batch.commit();
          setProjects((prev) =>
            prev.map((p) => (p.id === proj.id ? { ...p, projectStatus: 'Archived' } : p))
          );
        } catch (err) {
          console.error('Archive failed:', err);
        } finally {
          setIsArchiving(false);
          setArchiveTarget(null);
        }
      };

      const requestArchive = (proj) => {
        if ((proj.projectStatus || '').toLowerCase() === 'archived') return;
        setArchiveTarget(proj);
      };

      const actions = ['Open hub', 'Edit project', 'Archive project'];

  return (
    <div className='space-y-6'>
        <PageHeader
          title="Projects"
          subtitle="Delivery portfolio — open a project hub for phases, work packages, and board."
          actionLabel="New project"
          actionTo="/new-project"
        />
        
        <div className="card overflow-hidden">
          <TableToolbar
            title="All projects"
            subtitle={`${projects.length} total`}
            searchValue={searchTerm}
            onSearchChange={setSearchTerm}
            searchPlaceholder="Search by project name…"
          >
            <FilterDropdown options={options} onSelect={handleFilter} />
          </TableToolbar>
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  {tableHeaders.map((h) => (
                    <th key={h} scope="col">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {currentPage.length === 0 ? (
                  <tr>
                    <td colSpan={colCount}>
                      {isLoading ? (
                        <SkeletonTable rows={3} cols={colCount} />
                      ) : (
                        <EmptyState
                          title="No projects found"
                          description="Start by creating a new project for your team."
                          actionLabel="New Project"
                          onAction={() => {}}
                        />
                      )}
                    </td>
                  </tr>
                ) : (
                  currentPage.map((proj) => (
                    <tr
                      key={proj.id}
                      className="cursor-pointer"
                      onClick={() => openHub(proj)}
                    >
                      <td className="text-slate-600 max-w-[140px] truncate">
                        {Array.isArray(proj.projectLeads) ? proj.projectLeads.join(', ') : proj.projectLeads}
                      </td>
                      <td>
                        <div className="flex items-center gap-2 font-medium text-slate-900">
                          <FolderIcon className="text-amber-600 w-4 h-4 shrink-0" />
                          {proj.projectName}
                        </div>
                      </td>
                      <td><span className="badge-type">{proj.projectType || 'Technology'}</span></td>
                      <td><span className="badge-priority">{proj.projectPriority || 'Medium'}</span></td>
                      <td>
                        <div className="flex items-center gap-2 text-slate-600">
                          <UserGroupIcon className="text-amber-500 w-4 h-4 shrink-0" />
                          {proj.projectTeam}
                        </div>
                      </td>
                      <td className="text-slate-600">{proj.projectStartDate || '—'}</td>
                      <td className="text-slate-600">{proj.projectDueDate || '—'}</td>
                      <td><StatusBadge status={proj.projectStatus} /></td>
                      <td className="text-right" onClick={(e) => e.stopPropagation()}>
                        <TableActionsMenu
                          isOpen={openRow === proj.id}
                          onToggle={() => setOpenRow(openRow === proj.id ? null : proj.id)}
                          actions={actions}
                          onAction={(action) => {
                            if (action === 'Edit project') handleEditModal(proj);
                            else if (action === 'Open hub') openHub(proj);
                            else if (action === 'Archive project') requestArchive(proj);
                            setOpenRow(null);
                          }}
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
            itemLabel="projects"
          />
        </div>

        <ModalShell
          isOpen={isEditModalOpen}
          onClose={() => setIsEditModalOpen(false)}
          icon={PencilSquareIcon}
          context={project?.id?.slice(0, 8)}
          title="Edit project"
          subtitle={project?.projectName}
          size="xl"
          footer={
            <ModalFooter
              onCancel={() => setIsEditModalOpen(false)}
              submitForm="edit-project-form"
              submitLabel="Save changes"
            />
          }
        >
          <EditProject setIsEditModalOpen={setIsEditModalOpen} project={project} />
        </ModalShell>

        <ConfirmDialog
          isOpen={!!archiveTarget}
          title="Archive project?"
          message={`"${archiveTarget?.projectName}" will be moved to Archived status. You can still view it by filtering for Archived projects.`}
          confirmLabel={isArchiving ? 'Archiving…' : 'Archive project'}
          cancelLabel="Cancel"
          variant="warning"
          onConfirm={() => {
            if (!isArchiving && archiveTarget) handleArchive(archiveTarget);
          }}
          onCancel={() => !isArchiving && setArchiveTarget(null)}
        />
    </div>
  )
}

export default Projects