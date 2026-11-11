import { Link } from 'react-router-dom';
import { FolderIcon } from '@heroicons/react/24/outline';
import PageHeader from '../../../components/shared/PageHeader';
import EmptyState from '../../../components/EmptyState';

/**
 * Projects view (README §14.5): filtered requests where classification == project.
 * Not a separate project-management module — hub/Kanban/phases discarded.
 */
export default function ProjectsView() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Projects"
        subtitle="Requests classified as Project (30–90 day time requirement). This is a filtered work queue — not a Gantt or phase tracker."
      />
      <div className="card p-6 space-y-4">
        <div className="flex items-start gap-3">
          <div className="modal-header-icon">
            <FolderIcon className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Classification filter</h2>
            <p className="text-sm text-slate-600 mt-1 leading-relaxed">
              Open the requests list filtered to Project-classified items. Full project milestones,
              child tasks, and Kanban boards are intentionally out of scope for this product.
            </p>
          </div>
        </div>
        <Link to="/tasks?classification=project" className="btn-primary inline-flex">
          View project-classified requests
        </Link>
        <EmptyState
          title="No separate project workspace"
          description="Use Requests → filter by classification “Project”, or My Work for items assigned to you."
        />
      </div>
    </div>
  );
}
