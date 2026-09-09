import { useEffect, useState } from 'react';
import {
  ClipboardDocumentListIcon,
  EnvelopeIcon,
  RocketLaunchIcon,
} from '@heroicons/react/24/outline';
import SidePanel from '../../../../components/shared/SidePanel';
import StatusBadge from '../../../../components/shared/StatusBadge';
import WorkflowStatusPicker from '../../../../components/shared/WorkflowStatusPicker';
import SegmentedTabs from '../../../../components/shared/SegmentedTabs';
import ActivityTimeline from '../../../../components/shared/ActivityTimeline';
import ModalAlert from '../../../../components/shared/ModalAlert';
import {
  getRequestStatus,
  getRequestPriority,
  getRequestDueDate,
} from '../../../../utils/requestUtils';
import { parseRequestDate, isOverdue } from '../../../../utils/dateUtils';
import { normalizeTaskStatus } from '../../../../constants/taskConstants';
import { PRIORITIES } from '../../../../constants/catalog';
import {
  normalizeImplementationDocumentation,
} from '../../../../constants/implementationDocs';
import {
  validateImplementationDocumentation,
  firstImplementationDocError,
} from '../../../../utils/implementationDocsValidation';
import { useAuth } from '../../../../hooks/AuthContext';
import { usePermissions } from '../../../../hooks/usePermissions';
import { useActiveUsers, usersToSelectOptions } from '../../../../hooks/useActiveUsers';
import {
  fetchIntakeActivity,
  assignIntakeTask,
  updateIntakeTaskStatus,
  updateIntakeImplementationDocs,
} from '../../../../lib/taskService';
import ImplementationDocumentationForm from './ImplementationDocumentationForm';
import ImplementationDocumentationView from './ImplementationDocumentationView';

function DetailField({ label, value }) {
  return (
    <div>
      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">{label}</p>
      <p className="mt-0.5 text-sm font-medium text-slate-800 break-words">{value || '—'}</p>
    </div>
  );
}

export default function TaskSidePanel({
  row,
  onClose,
  onRefresh,
  canConvert,
  onConvert,
  onInquire,
  initialSection = 'overview',
}) {
  const { currentUser } = useAuth();
  const { canAssignTasks } = usePermissions();
  const { data: activeUsers = [] } = useActiveUsers();
  const teamOptions = usersToSelectOptions(activeUsers);

  const [section, setSection] = useState(initialSection);
  const [activity, setActivity] = useState([]);
  const [activityLoading, setActivityLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [saving, setSaving] = useState(false);
  const [docErrors, setDocErrors] = useState({});

  const [assignTo, setAssignTo] = useState(row?.assignedTo || row?.assigned_to || '');
  const [assignNotes, setAssignNotes] = useState('');

  const currentStatus = normalizeTaskStatus(row?.status || row?.request_status || 'new');
  const [status, setStatus] = useState(currentStatus);
  const [priority, setPriority] = useState(
    (row?.priority || row?.request_priority || 'medium').toString().toLowerCase()
  );
  const [closureDays, setClosureDays] = useState(row?.estimated_closure_days || '');
  const [observation, setObservation] = useState(row?.observation || '');
  const [implDocs, setImplDocs] = useState(() =>
    normalizeImplementationDocumentation(row?.implementationDocumentation)
  );

  useEffect(() => {
    setSection(initialSection);
  }, [initialSection, row?.id]);

  useEffect(() => {
    if (!row?.id) return;
    setStatus(normalizeTaskStatus(row?.status || row?.request_status || 'new'));
    setPriority((row?.priority || row?.request_priority || 'medium').toString().toLowerCase());
    setClosureDays(row?.estimated_closure_days || '');
    setObservation(row?.observation || '');
    setAssignTo(row?.assignedTo || row?.assigned_to || '');
    setImplDocs(normalizeImplementationDocumentation(row?.implementationDocumentation));
    setDocErrors({});
  }, [row?.id, row?.status, row?.request_status, row?.implementationDocumentation]);

  useEffect(() => {
    if (!row?.id) return;
    let mounted = true;
    setActivityLoading(true);
    fetchIntakeActivity(row).then((items) => {
      if (mounted) {
        setActivity(items);
        setActivityLoading(false);
      }
    });
    return () => { mounted = false; };
  }, [row?.id, success]);

  if (!row) return null;

  const title =
    row.title ||
    row.improvement_description ||
    `Task ${row.row_id || row.id?.slice(0, 8)}`;
  const displayStatus = getRequestStatus(row);
  const displayPriority = getRequestPriority(row);
  const due = getRequestDueDate(row);
  const created =
    parseRequestDate(row.createdAt) ||
    parseRequestDate(row.created_at) ||
    parseRequestDate(row.timestamp);
  const overdue = due && isOverdue(due) && displayStatus !== 'Done';
  const linked = row.projectId || row.linkedProjectId;
  const taskLabel = row.row_id || row.id?.slice(0, 8);
  const showImplDocsForm = status === 'done';
  const isAlreadyDone = currentStatus === 'done';
  const canEditWorkflow = canAssignTasks;

  const priorityTabs = PRIORITIES.map((p) => ({ id: p.value, label: p.label }));

  const reloadActivity = async () => {
    const items = await fetchIntakeActivity(row);
    setActivity(items);
  };

  const handleAssign = async () => {
    setError('');
    setSuccess('');
    if (!canEditWorkflow) {
      setError('You do not have permission to assign tasks.');
      return;
    }
    if (!assignTo) {
      setError('Choose an assignee.');
      return;
    }
    setSaving(true);
    try {
      await assignIntakeTask({
        row,
        assignedTo: assignTo,
        assignedBy: currentUser?.email,
        notes: assignNotes,
        currentUserEmail: currentUser?.email,
      });
      setSuccess('Task assigned.');
      onRefresh?.();
      await reloadActivity();
    } catch (err) {
      setError(err.message || 'Failed to assign task.');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusSave = async () => {
    setError('');
    setSuccess('');
    setDocErrors({});
    if (!canEditWorkflow) {
      setError('You do not have permission to update workflow.');
      return;
    }
    if (!closureDays || closureDays < 1) {
      setError('Estimated completion days (1–90) is required.');
      return;
    }
    if ((status === 'done' || status === 'cancelled') && !observation?.trim()) {
      setError('Add a short observation when marking Done or Cancelled.');
      return;
    }

    let docsPayload;
    if (status === 'done') {
      const { isValid, errors, normalized } = validateImplementationDocumentation(implDocs);
      if (!isValid) {
        setDocErrors(errors);
        setError(firstImplementationDocError(errors) || 'Fix documentation errors before saving.');
        return;
      }
      docsPayload = normalized;
    }

    const today = new Date();
    const closureDate = new Date(today);
    closureDate.setDate(today.getDate() + parseInt(closureDays, 10));
    const formattedDate = closureDate.toISOString().split('T')[0];

    setSaving(true);
    try {
      await updateIntakeTaskStatus({
        row,
        status,
        priority,
        estimatedClosureDays: closureDays,
        estimatedClosureDate: formattedDate,
        triageSize: row.triageSize || '',
        observation,
        currentUserEmail: currentUser?.email,
        ...(docsPayload ? { implementationDocumentation: docsPayload } : {}),
      });
      if (docsPayload) setImplDocs(docsPayload);
      setSuccess('Workflow updated.');
      onRefresh?.();
      await reloadActivity();
    } catch (err) {
      setError(err.message || 'Failed to update status.');
    } finally {
      setSaving(false);
    }
  };

  const handleDocsOnlySave = async () => {
    setError('');
    setSuccess('');
    setDocErrors({});
    if (!canEditWorkflow) {
      setError('You do not have permission to update documentation.');
      return;
    }
    const { isValid, errors, normalized } = validateImplementationDocumentation(implDocs);
    if (!isValid) {
      setDocErrors(errors);
      setError(firstImplementationDocError(errors) || 'Fix documentation errors before saving.');
      return;
    }
    setSaving(true);
    try {
      const saved = await updateIntakeImplementationDocs({
        row,
        implementationDocumentation: normalized,
        currentUserEmail: currentUser?.email,
      });
      setImplDocs(saved);
      setSuccess('Implementation documentation saved.');
      onRefresh?.();
      await reloadActivity();
    } catch (err) {
      setError(err.message || 'Failed to save documentation.');
    } finally {
      setSaving(false);
    }
  };

  const tabs = [
    { id: 'overview', label: 'Overview' },
    { id: 'workflow', label: 'Workflow' },
    { id: 'activity', label: 'Activity' },
  ];

  return (
    <SidePanel
      isOpen
      onClose={onClose}
      icon={ClipboardDocumentListIcon}
      context={taskLabel}
      title={title}
      subtitle={`${row.type || row.improvement_type || 'Intake'} · ${displayPriority} priority`}
      footer={
        <div className="flex flex-wrap items-center gap-2 w-full">
          {onInquire && (
            <button type="button" className="btn-secondary text-xs" onClick={onInquire}>
              <EnvelopeIcon className="h-4 w-4 inline mr-1" />
              Contact requestor
            </button>
          )}
          {canConvert && onConvert && !linked && (
            <button type="button" className="btn-primary text-xs ml-auto" onClick={onConvert}>
              <RocketLaunchIcon className="h-4 w-4 inline mr-1" />
              Convert to project
            </button>
          )}
        </div>
      }
    >
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <StatusBadge status={displayStatus} />
        {overdue && (
          <span className="badge bg-red-50 text-red-700 ring-1 ring-red-200">Overdue</span>
        )}
        {linked && (
          <span className="badge bg-amber-50 text-amber-800 ring-1 ring-amber-200">Linked to project</span>
        )}
        {row.suggestConversion && (
          <span className="badge bg-sky-50 text-sky-800 ring-1 ring-sky-200">Conversion suggested</span>
        )}
      </div>

      <SegmentedTabs tabs={tabs} active={section} onChange={setSection} />

      <ModalAlert type="error" message={error} />
      <ModalAlert type="success" message={success} />

      <div className="mt-5">
        {section === 'overview' && (
          <div className="space-y-5">
            <section>
              <h3 className="section-label !mb-2">Description</h3>
              <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap rounded-xl bg-slate-50 border border-slate-100 p-4">
                {row.description || row.improvement_description || '—'}
              </p>
            </section>
            <div className="grid grid-cols-2 gap-4">
              <DetailField label="Assigned to" value={row.assignedTo || row.assigned_to || 'Unassigned'} />
              <DetailField label="Requested by" value={row.requestedBy || row.requestor} />
              <DetailField
                label="Systems"
                value={
                  Array.isArray(row.systemsInvolved)
                    ? row.systemsInvolved.join(', ')
                    : row.systems_involved
                }
              />
              <DetailField label="Department" value={row.department || row.departments} />
              <DetailField
                label="Markets"
                value={
                  Array.isArray(row.countries)
                    ? row.countries.join(', ')
                    : row.benefiting_market
                }
              />
              <DetailField
                label="Created"
                value={created ? created.toLocaleDateString() : row.timestamp || '—'}
              />
              <DetailField label="Due" value={due ? String(due).slice(0, 10) : '—'} />
              {row.estimatedHours != null && Number(row.estimatedHours) > 0 && (
                <DetailField label="Est. hours" value={row.estimatedHours} />
              )}
            </div>
            {row.observation && (
              <section>
                <h3 className="section-label !mb-2">Closing observation</h3>
                <p className="text-sm text-slate-700 leading-relaxed rounded-xl bg-slate-50 border border-slate-100 p-4 whitespace-pre-wrap">
                  {row.observation}
                </p>
              </section>
            )}
            {isAlreadyDone && (
              <section className="pt-2 border-t border-slate-100">
                {canEditWorkflow ? (
                  <div className="space-y-4">
                    <ImplementationDocumentationForm
                      value={implDocs}
                      onChange={setImplDocs}
                      errors={docErrors}
                      disabled={saving}
                    />
                    <button
                      type="button"
                      className="btn-secondary w-full"
                      onClick={handleDocsOnlySave}
                      disabled={saving}
                    >
                      {saving ? 'Saving…' : 'Save documentation'}
                    </button>
                  </div>
                ) : (
                  <ImplementationDocumentationView value={implDocs} compactEmpty />
                )}
              </section>
            )}
            {row.conversionCriteriaMet?.length > 0 && (
              <p className="text-xs text-amber-800 bg-amber-50 border border-amber-100 rounded-xl px-3 py-2">
                Conversion criteria met: {row.conversionCriteriaMet.join(', ')}
              </p>
            )}
          </div>
        )}

        {section === 'workflow' && (
          <div className="space-y-6">
            {!canEditWorkflow && (
              <p className="text-xs text-slate-500 bg-slate-50 border border-slate-100 rounded-xl px-3 py-2">
                You can view this workflow. Assigning and status updates require Team Lead or above.
              </p>
            )}

            <section>
              <h3 className="text-sm font-semibold text-slate-800 mb-2">Assign owner</h3>
              <select
                value={assignTo}
                onChange={(e) => setAssignTo(e.target.value)}
                className="form-input mb-2"
                disabled={!canEditWorkflow || saving}
              >
                <option value="">Select assignee…</option>
                {teamOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
              <textarea
                rows={2}
                value={assignNotes}
                onChange={(e) => setAssignNotes(e.target.value)}
                className="form-input resize-y text-sm mb-2"
                placeholder="Handoff notes (optional)"
                disabled={!canEditWorkflow || saving}
              />
              <button
                type="button"
                className="btn-secondary w-full"
                onClick={handleAssign}
                disabled={!canEditWorkflow || saving}
              >
                {saving ? 'Saving…' : 'Confirm assignment'}
              </button>
            </section>

            <section className="pt-5 border-t border-slate-100">
              <h3 className="text-sm font-semibold text-slate-800 mb-3">Advance status</h3>
              <WorkflowStatusPicker
                value={status}
                currentValue={currentStatus}
                onChange={setStatus}
              />
              <div className="mt-4">
                <p className="section-label mb-2">Priority</p>
                <SegmentedTabs tabs={priorityTabs} active={priority} onChange={setPriority} />
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3">
                <div>
                  <label className="section-label">Days to complete</label>
                  <input
                    type="number"
                    min={1}
                    max={90}
                    value={closureDays}
                    onChange={(e) => setClosureDays(e.target.value)}
                    className="form-input"
                    placeholder="14"
                    disabled={!canEditWorkflow || saving}
                  />
                </div>
              </div>
              {(status === 'done' || status === 'cancelled') && (
                <div className="mt-3">
                  <label className="section-label">Observation *</label>
                  <textarea
                    rows={3}
                    value={observation}
                    onChange={(e) => setObservation(e.target.value)}
                    className="form-input resize-y"
                    placeholder="Required when closing…"
                    disabled={!canEditWorkflow || saving}
                  />
                </div>
              )}

              {showImplDocsForm && (
                <div className="mt-5 pt-5 border-t border-slate-100">
                  <ImplementationDocumentationForm
                    value={implDocs}
                    onChange={setImplDocs}
                    errors={docErrors}
                    disabled={!canEditWorkflow || saving}
                  />
                </div>
              )}

              <button
                type="button"
                className="btn-primary w-full mt-4"
                onClick={handleStatusSave}
                disabled={!canEditWorkflow || saving}
              >
                {saving ? 'Saving…' : 'Apply workflow changes'}
              </button>
            </section>
          </div>
        )}

        {section === 'activity' && (
          <ActivityTimeline items={activity} loading={activityLoading} />
        )}
      </div>
    </SidePanel>
  );
}
