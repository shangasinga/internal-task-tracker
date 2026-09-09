import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeftIcon,
  FolderIcon,
  PencilSquareIcon,
  PlusIcon,
  Squares2X2Icon,
} from '@heroicons/react/24/outline';
import {
  fetchProjectHub,
  updateWorkPackageStatus,
  computeProjectProgress,
} from '../../../lib/projectDelivery';
import { useAuth } from '../../../hooks/AuthContext';
import { formatArrayData, formatTimestamp } from '../../../utils/statusHelpers';
import PageHeader from '../../../components/shared/PageHeader';
import StatusBadge from '../../../components/shared/StatusBadge';
import SegmentedTabs from '../../../components/shared/SegmentedTabs';
import EmptyState from '../../../components/EmptyState';
import PhaseProgressBar from '../components/PhaseProgressBar';
import WorkPackageTable from '../components/WorkPackageTable';
import ProjectKanban from '../components/ProjectKanban';
import ModalShell from '../../../components/shared/ModalShell';
import ModalFooter from '../../../components/shared/ModalFooter';
import EditProject from '../components/EditProject';

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'phases', label: 'Phases' },
  { id: 'work', label: 'Work packages' },
  { id: 'board', label: 'Board' },
  { id: 'activity', label: 'Activity' },
];

export default function ProjectHub() {
  const { projectId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { currentUser } = useAuth();

  const tab = searchParams.get('tab') || 'overview';
  const setTab = (id) => setSearchParams(id === 'overview' ? {} : { tab: id });

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [savingId, setSavingId] = useState(null);
  const [editOpen, setEditOpen] = useState(false);
  const [phaseFilter, setPhaseFilter] = useState('all');

  const load = useCallback(async () => {
    if (!projectId) return;
    setLoading(true);
    setError('');
    try {
      const hub = await fetchProjectHub(projectId);
      if (!hub) {
        setError('Project not found');
        setData(null);
      } else {
        setData(hub);
      }
    } catch (err) {
      console.error(err);
      setError(err.message || 'Failed to load project');
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleStatusChange = async (wp, newStatus) => {
    setSavingId(wp.id);
    try {
      const updated = await updateWorkPackageStatus({
        workPackage: wp,
        newStatus,
        performedBy: currentUser?.email,
      });
      setData((prev) => {
        if (!prev) return prev;
        const workPackages = prev.workPackages.map((w) =>
          w.id === updated.id && w._sourceCollection === updated._sourceCollection
            ? updated
            : w
        );
        return {
          ...prev,
          workPackages,
          progress: computeProjectProgress(prev.phases, workPackages),
        };
      });
    } catch (err) {
      console.error(err);
      setError(err.message || 'Failed to update status');
    } finally {
      setSavingId(null);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-10 bg-slate-100 rounded-xl w-1/3" />
        <div className="h-48 bg-slate-100 rounded-2xl" />
        <div className="h-64 bg-slate-100 rounded-2xl" />
      </div>
    );
  }

  if (error && !data) {
    return (
      <EmptyState
        title="Project unavailable"
        description={error}
        actionLabel="Back to projects"
        onAction={() => navigate('/projects')}
      />
    );
  }

  const { project, phases, workPackages, history, progress } = data;
  const filteredWps =
    phaseFilter === 'all'
      ? workPackages
      : phaseFilter === 'unassigned'
        ? workPackages.filter((w) => !w.phaseId)
        : workPackages.filter((w) => w.phaseId === phaseFilter);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <Link
          to="/projects"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-500 hover:text-amber-700"
        >
          <ArrowLeftIcon className="h-4 w-4" />
          Projects
        </Link>
      </div>

      <PageHeader
        title={project.projectName || project.name || 'Project'}
        subtitle={project.projectDescription || project.description || 'Delivery hub'}
      >
        <button type="button" className="btn-secondary" onClick={() => setEditOpen(true)}>
          Edit
        </button>
        <Link to={`/new-task?projectId=${projectId}`} className="btn-primary gap-1.5">
          <PlusIcon className="h-4 w-4" />
          Work package
        </Link>
      </PageHeader>

      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge status={project.projectStatus || project.status || 'Open'} />
        <span className="badge-priority">{project.projectPriority || 'Medium'}</span>
        <span className="badge-type">{project.projectType || 'Technology'}</span>
        <span className="text-xs text-slate-500 ml-auto tabular-nums">
          {progress.done}/{progress.total} work packages · {progress.percent}% complete
        </span>
      </div>

      <PhaseProgressBar percent={progress.percent} label="Overall delivery progress" />

      <SegmentedTabs tabs={TABS} active={tab} onChange={setTab} />

      {error && (
        <p className="text-sm text-red-700 bg-red-50 border border-red-100 rounded-xl px-4 py-2">{error}</p>
      )}

      {tab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <section className="lg:col-span-2 card p-5 space-y-5">
            <h2 className="text-sm font-bold text-slate-900">Summary</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              <Meta label="Lead" value={formatArrayData(project.projectLeads)} />
              <Meta label="Team" value={project.projectTeam || '—'} />
              <Meta label="Due" value={project.projectDueDate || '—'} />
              <Meta label="Start" value={project.projectStartDate || '—'} />
              <Meta label="Members" value={formatArrayData(project.projectAssignees || project.projectMembers)} />
              <Meta label="Stakeholders" value={project.projectStakeholders || '—'} />
            </div>
            {(project.projectDescription || project.description) && (
              <div>
                <p className="section-label">Description</p>
                <p className="text-sm text-slate-700 whitespace-pre-wrap leading-relaxed">
                  {project.projectDescription || project.description}
                </p>
              </div>
            )}
            <div>
              <p className="section-label mb-3">Phase health</p>
              <div className="space-y-3">
                {phases.length === 0 && (
                  <p className="text-sm text-slate-400">No phases yet.</p>
                )}
                {phases.map((p) => {
                  const pp = progress.byPhase[p.id] || { percent: 0, total: 0, done: 0 };
                  return (
                    <div key={p.id} className="rounded-xl border border-slate-100 p-3">
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <p className="text-sm font-semibold text-slate-800">{p.phaseName}</p>
                        <StatusBadge status={p.phaseStatus || 'Open'} />
                      </div>
                      <PhaseProgressBar
                        percent={pp.percent}
                        label={`${pp.done}/${pp.total} packages`}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          <aside className="space-y-4">
            <div className="card p-5">
              <h3 className="text-sm font-bold text-slate-900 mb-3">Status mix</h3>
              <div className="space-y-2">
                {Object.entries(progress.byStatus || {}).map(([status, count]) => (
                  <div key={status} className="flex items-center justify-between text-sm">
                    <StatusBadge status={status} />
                    <span className="font-semibold tabular-nums text-slate-800">{count}</span>
                  </div>
                ))}
                {!Object.keys(progress.byStatus || {}).length && (
                  <p className="text-xs text-slate-400">No packages yet</p>
                )}
              </div>
            </div>
            <div className="card p-5 space-y-2">
              <h3 className="text-sm font-bold text-slate-900 mb-2">Shortcuts</h3>
              <button type="button" className="dashboard-quick-tile w-full" onClick={() => setTab('board')}>
                <Squares2X2Icon className="h-5 w-5 text-amber-600" />
                <span className="text-xs font-semibold">Open board</span>
              </button>
              <Link to="/new-phase" className="dashboard-quick-tile w-full">
                <FolderIcon className="h-5 w-5 text-amber-600" />
                <span className="text-xs font-semibold">Add phase</span>
              </Link>
            </div>
          </aside>
        </div>
      )}

      {tab === 'phases' && (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="data-table text-sm">
              <thead>
                <tr>
                  <th>Phase</th>
                  <th>Status</th>
                  <th>Due</th>
                  <th>Progress</th>
                </tr>
              </thead>
              <tbody>
                {phases.length === 0 ? (
                  <tr>
                    <td colSpan={4}>
                      <EmptyState
                        title="No phases"
                        description="Add phases to structure delivery."
                        actionLabel="New phase"
                        onAction={() => navigate(`/new-phase?projectId=${projectId}`)}
                      />
                    </td>
                  </tr>
                ) : (
                  phases.map((p) => {
                    const pp = progress.byPhase[p.id] || { percent: 0, total: 0, done: 0 };
                    return (
                      <tr key={p.id}>
                        <td className="font-semibold text-slate-900">{p.phaseName}</td>
                        <td><StatusBadge status={p.phaseStatus || 'Open'} /></td>
                        <td className="text-slate-600">{p.phaseDueDate || '—'}</td>
                        <td className="min-w-[160px]">
                          <PhaseProgressBar percent={pp.percent} label={`${pp.done}/${pp.total}`} />
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'work' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2 items-center">
            <select
              className="form-input max-w-xs"
              value={phaseFilter}
              onChange={(e) => setPhaseFilter(e.target.value)}
            >
              <option value="all">All phases</option>
              <option value="unassigned">Unassigned</option>
              {phases.map((p) => (
                <option key={p.id} value={p.id}>{p.phaseName}</option>
              ))}
            </select>
            <Link to={`/new-task?projectId=${projectId}`} className="btn-secondary text-xs ml-auto">New work package</Link>
          </div>
          <WorkPackageTable
            workPackages={filteredWps}
            phases={phases}
            onStatusChange={handleStatusChange}
          />
        </div>
      )}

      {tab === 'board' && (
        <div className="space-y-4">
          <p className="text-xs text-slate-500">
            Drag a card onto another column to update status. One write per move — no live listeners.
          </p>
          <ProjectKanban
            workPackages={workPackages}
            onMove={handleStatusChange}
            savingId={savingId}
          />
        </div>
      )}

      {tab === 'activity' && (
        <div className="card divide-y divide-slate-50">
          {history.length === 0 && (
            <p className="text-sm text-slate-400 text-center py-10">No activity recorded yet.</p>
          )}
          {history.map((h) => (
            <div key={h.id} className="px-5 py-3.5 flex flex-col sm:flex-row sm:justify-between gap-1">
              <div>
                <p className="text-sm font-semibold text-slate-800">{h.event}</p>
                <p className="text-xs text-slate-500 mt-0.5">
                  {h.from && h.to ? `${h.from} → ${h.to}` : ''}
                  {h.workPackageTitle ? ` · ${h.workPackageTitle}` : ''}
                  {h.user ? ` · ${h.user}` : ''}
                </p>
              </div>
              <span className="text-xs text-slate-400 shrink-0">{formatTimestamp(h.timestamp)}</span>
            </div>
          ))}
        </div>
      )}

      <ModalShell
        isOpen={editOpen}
        onClose={() => setEditOpen(false)}
        icon={PencilSquareIcon}
        context={project.id?.slice(0, 8)}
        title="Edit project"
        subtitle={project.projectName}
        size="xl"
        footer={
          <ModalFooter
            onCancel={() => setEditOpen(false)}
            submitForm="edit-project-form"
            submitLabel="Save changes"
          />
        }
      >
        <EditProject
          project={project}
          setIsEditModalOpen={setEditOpen}
          onSuccess={(updated) => {
            setData((prev) => (prev ? { ...prev, project: { ...prev.project, ...updated } } : prev));
            setEditOpen(false);
          }}
        />
      </ModalShell>
    </div>
  );
}

function Meta({ label, value }) {
  return (
    <div>
      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">{label}</p>
      <p className="mt-0.5 text-sm font-medium text-slate-800 break-words">{value || '—'}</p>
    </div>
  );
}
