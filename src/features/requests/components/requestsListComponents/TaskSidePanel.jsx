import { useCallback, useEffect, useState } from 'react';
import { fetchRequestDetail } from '../../../../lib/firestore/requestRepository';
import {
  ClipboardDocumentListIcon,
  EnvelopeIcon,
  LinkIcon,
} from '@heroicons/react/24/outline';
import { statusLinkFor } from '../../../../lib/statusLink';
import ButtonSpinner from '../../../../components/shared/ButtonSpinner';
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
  isRequestOverdue,
} from '../../../../utils/requestUtils';
import { parseRequestDate } from '../../../../utils/dateUtils';
import { normalizeTaskStatus, statusToDisplay } from '../../../../constants/taskConstants';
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
  saveRequestCategory,
  updateIntakeTaskStatus,
  updateIntakeImplementationDocs,
} from '../../../../lib/taskService';
import { setRequestFlags } from '../../../../lib/requestCollaboration';
import { normalizeParticipants, participantOptions } from '../../../../lib/participants';
import { updateRequestParticipants } from '../../../../lib/requestParticipants';
import ParticipantPicker from './ParticipantPicker';
import ImplementationDocumentationForm from './ImplementationDocumentationForm';
import ImplementationDocumentationView from './ImplementationDocumentationView';
import RequestInquiries from './RequestInquiries';
import SimilarSolvedRequests from './SimilarSolvedRequests';
import { fetchRequestCategories } from '../../../../lib/requestCategories';
import { UNCATEGORIZED_LABEL } from '../../../../lib/categoryTag';
import { displayText } from '../../../../utils/displayText';
import SectionErrorBoundary from '../../../../components/shared/SectionErrorBoundary';
import {
  RequestAttachmentsSection,
  RequestMessageHistory,
  RequestNotesSection,
  RequestTimeSection,
} from './RequestRecordSections';

function fieldText(value) {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return displayText(value);
}

function DetailField({ label, value }) {
  const text = fieldText(value);
  return (
    <div>
      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">{label}</p>
      <p className="mt-0.5 text-sm font-medium text-slate-800 break-words">{text || '—'}</p>
    </div>
  );
}

export default function TaskSidePanel({
  row: openedRow,
  onClose,
  onRefresh,
  initialSection = 'overview',
}) {
  // The panel keeps its own copy of the request and reloads it after each save,
  // so the status badge, Overdue and "current status" reflect what was saved.
  const [row, setRow] = useState(openedRow);
  useEffect(() => {
    setRow(openedRow);
  }, [openedRow]);
  const refreshAfterSave = useCallback(async () => {
    onRefresh?.();
    if (!openedRow?.id) return;
    try {
      const fresh = await fetchRequestDetail(openedRow.id);
      if (fresh) setRow({ ...fresh, status: statusToDisplay(fresh.status), request_status: statusToDisplay(fresh.status) });
    } catch {
      /* Keep showing the saved form values; the list refresh still runs. */
    }
  }, [onRefresh, openedRow?.id]);
  const { currentUser } = useAuth();
  const { canAssignTasks } = usePermissions();
  const { data: activeUsers = [] } = useActiveUsers();
  const teamOptions = usersToSelectOptions(activeUsers);

  const [section, setSection] = useState(initialSection);
  const [activity, setActivity] = useState([]);
  const [activityLimit, setActivityLimit] = useState(30);
  const [activityLoading, setActivityLoading] = useState(true);
  const [activityError, setActivityError] = useState('');
  const [messageReload, setMessageReload] = useState(0);
  const [needsClarification, setNeedsClarification] = useState(!!row?.needsClarification);
  const [needsRework, setNeedsRework] = useState(!!row?.needsRework);
  const [flagReason, setFlagReason] = useState(fieldText(row?.flagReason));
  const [deferralReviewDate, setDeferralReviewDate] = useState(
    fieldText(row?.deferralReviewDate).slice(0, 10)
  );
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [saving, setSaving] = useState(false);
  const [docErrors, setDocErrors] = useState({});

  const [assignTo, setAssignTo] = useState(fieldText(row?.assignedTo || row?.assigned_to));
  const [assignNotes, setAssignNotes] = useState('');
  const [participants, setParticipants] = useState(() => normalizeParticipants(row?.participants));
  const [categoryTag, setCategoryTag] = useState(
    typeof row?.categoryTag === 'string' && row.categoryTag !== 'other' ? row.categoryTag : ''
  );
  const [categories, setCategories] = useState([]);
  const selectedCategory = categories.find((item) => item.tag === categoryTag);
  const categoryPayload = {
    categoryTag: categoryTag || '',
    categoryName: selectedCategory?.name || row?.categoryName || categoryTag || '',
  };

  const currentStatus = normalizeTaskStatus(row?.status || row?.request_status || 'new');
  const [status, setStatus] = useState(currentStatus);
  const [priority, setPriority] = useState(
    (row?.priority || row?.request_priority || 'medium').toString().toLowerCase()
  );
  const [closureDays, setClosureDays] = useState(fieldText(row?.estimated_closure_days));
  const [observation, setObservation] = useState(fieldText(row?.observation));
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
    setClosureDays(fieldText(row?.estimated_closure_days));
    setObservation(fieldText(row?.observation));
    setAssignTo(fieldText(row?.assignedTo || row?.assigned_to));
    setParticipants(normalizeParticipants(row?.participants));
    setCategoryTag(typeof row?.categoryTag === 'string' && row.categoryTag !== 'other' ? row.categoryTag : '');
    setNeedsClarification(!!row?.needsClarification);
    setNeedsRework(!!row?.needsRework);
    setFlagReason(fieldText(row?.flagReason));
    setDeferralReviewDate(fieldText(row?.deferralReviewDate).slice(0, 10));
    setImplDocs(normalizeImplementationDocumentation(row?.implementationDocumentation));
    setDocErrors({});
  }, [row?.id, row?.status, row?.request_status, row?.implementationDocumentation, row?.categoryTag]);

  useEffect(() => {
    let mounted = true;
    fetchRequestCategories()
      .then((items) => {
        if (mounted) setCategories(items);
      })
      .catch(() => {
        if (mounted) setCategories([]);
      });
    return () => {
      mounted = false;
    };
  }, [row?.id]);

  useEffect(() => {
    if (!row?.id) return;
    let mounted = true;
    setActivityLoading(true);
    setActivityError('');
    fetchIntakeActivity(row)
      .then((items) => {
        if (mounted) setActivity(items);
      })
      .catch((err) => {
        if (mounted) setActivityError(err.message || 'Activity could not be loaded.');
      })
      .finally(() => {
        if (mounted) setActivityLoading(false);
      });
    return () => { mounted = false; };
  }, [row?.id, success]);

  if (!row) return null;

  const title =
    displayText(row.title || row.improvement_description) ||
    `Task ${displayText(row.row_id || row.ticketNumber || row.id).slice(0, 8)}`;
  const displayStatus = getRequestStatus(row);
  const displayPriority = getRequestPriority(row);
  const due = getRequestDueDate(row);
  const created =
    parseRequestDate(row.createdAt) ||
    parseRequestDate(row.created_at) ||
    parseRequestDate(row.timestamp);
  const overdue = isRequestOverdue(row);
  const taskLabel = displayText(row.row_id || row.ticketNumber || row.id).slice(0, 24);
  const showImplDocsForm = status === 'solved';
  const isAlreadyDone = currentStatus === 'solved';
  const canEditWorkflow = canAssignTasks;

  const ownerEmail =
    fieldText(assignTo) || fieldText(row?.assignedTo || row?.assigned_to);
  const participantSelectOptions = participantOptions(activeUsers, {
    excludeEmail: ownerEmail,
    selected: participants,
  });
  const participantName = (email) =>
    activeUsers.find((user) => String(user?.email || '').toLowerCase() === email)
      ?.displayName || String(email).split('@')[0];

  const priorityTabs = PRIORITIES.map((p) => ({ id: p.value, label: p.label }));

  const reloadActivity = async () => {
    try {
      setActivityError('');
      setActivity(await fetchIntakeActivity(row));
    } catch (err) {
      setActivityError(err.message || 'Activity could not be loaded.');
    }
  };

  const handleAssignToMe = async () => {
    const me = currentUser?.email || '';
    setAssignTo(me);
    setError('');
    setSuccess('');
    if (!canEditWorkflow) {
      setError('You do not have permission to assign tasks.');
      return;
    }
    if (!me) return;
    setSaving(true);
    try {
      await assignIntakeTask({
        row,
        assignedTo: me,
        assignedBy: me,
        notes: assignNotes,
        currentUserEmail: me,
        ...categoryPayload,
      });
      setSuccess('Assigned to you.');
      await refreshAfterSave();
      await reloadActivity();
    } catch (err) {
      setError(err.message || 'Failed to assign task.');
    } finally {
      setSaving(false);
    }
  };

  const handleFlags = async () => {
    setError('');
    setSuccess('');
    if (!canEditWorkflow) {
      setError('You do not have permission to update flags.');
      return;
    }
    setSaving(true);
    try {
      await setRequestFlags({
        row,
        needsClarification,
        needsRework,
        reason: flagReason,
        currentUserEmail: currentUser?.email,
      });
      setSuccess('Flags saved.');
      await refreshAfterSave();
      await reloadActivity();
    } catch (err) {
      setError(err.message || 'Flags could not be saved.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveCategory = async () => {
    setError('');
    setSuccess('');
    if (!canEditWorkflow) {
      setError('You do not have permission to set a category.');
      return;
    }
    setSaving(true);
    try {
      await saveRequestCategory({
        row,
        ...categoryPayload,
        currentUserEmail: currentUser?.email,
      });
      setSuccess(categoryPayload.categoryTag ? 'Category saved.' : 'Category cleared. This request counts as Other.');
      await refreshAfterSave();
    } catch (err) {
      setError(err.message || 'Category could not be saved.');
    } finally {
      setSaving(false);
    }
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
        ...categoryPayload,
      });
      setSuccess('Task assigned.');
      await refreshAfterSave();
      await reloadActivity();
    } catch (err) {
      setError(err.message || 'Failed to assign task.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveParticipants = async () => {
    setError('');
    setSuccess('');
    if (!canEditWorkflow) {
      setError('You do not have permission to update participants.');
      return;
    }
    setSaving(true);
    try {
      const saved = await updateRequestParticipants({
        row,
        participants,
        currentUserEmail: currentUser?.email,
      });
      setParticipants(saved);
      setSuccess(
        saved.length
          ? 'Participants saved.'
          : 'Participants cleared.'
      );
      await refreshAfterSave();
      await reloadActivity();
    } catch (err) {
      setError(err.message || 'Participants could not be saved.');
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
    // Days drive the due date, so they matter only while the clock runs.
    const running = status === 'scoping' || status === 'wip';
    const daysValue = Number.parseInt(String(closureDays ?? ''), 10);
    if (running && !(daysValue >= 1 && daysValue <= 90)) {
      setError('Estimated completion days (1–90) is required for Scoping and WIP.');
      return;
    }
    const reopening = currentStatus === 'solved' && status === 'wip';
    if ((status === 'solved' || status === 'on_hold' || status === 'deferred' || reopening) && !observation?.trim()) {
      setError(
        status === 'solved'
          ? 'Add a short observation when marking Solved.'
          : reopening
            ? 'Add a reason when reopening a solved request.'
            : 'A reason is required for On Hold or Deferred.'
      );
      return;
    }

    let docsPayload;
    if (status === 'solved') {
      const { isValid, errors, normalized } = validateImplementationDocumentation(implDocs);
      if (!isValid) {
        setDocErrors(errors);
        setError(firstImplementationDocError(errors) || 'Fix documentation errors before saving.');
        return;
      }
      docsPayload = normalized;
    }

    let formattedDate = '';
    if (Number.isInteger(daysValue) && daysValue > 0) {
      const closureDate = new Date();
      closureDate.setDate(closureDate.getDate() + daysValue);
      formattedDate = closureDate.toISOString().split('T')[0];
    }

    setSaving(true);
    try {
      const saved = await updateIntakeTaskStatus({
        row,
        status,
        priority,
        estimatedClosureDays: closureDays,
        estimatedClosureDate: formattedDate,
        triageSize: row.triageSize || '',
        observation,
        currentUserEmail: currentUser?.email,
        ...(status === 'deferred' && deferralReviewDate ? { deferralReviewDate } : {}),
        ...(docsPayload ? { implementationDocumentation: docsPayload } : {}),
        ...(status === 'solved' ? { participants } : {}),
      });
      if (status === 'solved' && Array.isArray(saved.participants)) {
        setParticipants(saved.participants);
      }
      if (docsPayload) setImplDocs(docsPayload);
      setSuccess('Workflow updated.');
      await refreshAfterSave();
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
      await refreshAfterSave();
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
    { id: 'notes', label: 'Notes' },
    { id: 'messages', label: 'Messages' },
    { id: 'activity', label: 'Activity' },
  ];

  const requesterLink = statusLinkFor(row);
  const handleCopyStatusLink = async () => {
    setError('');
    try {
      await navigator.clipboard.writeText(requesterLink);
      setSuccess('Requester link copied. Paste it into your email so they can follow progress.');
    } catch {
      setError(`Copy did not work. The link is ${requesterLink}`);
    }
  };

  const pauseReason = row.onHoldReason || row.deferralReason || (currentStatus === 'on_hold' || currentStatus === 'deferred' ? row.observation : '');
  const visibleActivity = Array.isArray(activity) ? activity.slice(0, activityLimit) : [];

  return (
    <SidePanel
      isOpen
      onClose={onClose}
      icon={ClipboardDocumentListIcon}
      context={taskLabel}
      title={title}
      subtitle={`${displayText(row.type || row.improvement_type) || 'Intake'} · ${displayPriority} priority`}
      width={
        status === 'solved'
          ? 'w-full sm:max-w-[48rem] lg:max-w-[64rem]'
          : 'w-full sm:max-w-[42rem] lg:max-w-[56rem]'
      }
      footer={
        <div className="flex flex-col gap-2 w-full">
          {section === 'workflow' && canEditWorkflow && (
            <button
              type="button"
              className="btn-primary w-full"
              onClick={handleStatusSave}
              disabled={saving}
              aria-busy={saving}
            >
              {saving && <ButtonSpinner />}
              {saving
                ? 'Saving…'
                : status === 'solved'
                  ? 'Mark request solved'
                  : 'Apply workflow changes'}
            </button>
          )}
          <button type="button" className="btn-secondary text-sm" onClick={() => setSection('messages')}>
            <EnvelopeIcon className="h-4 w-4 inline mr-1" />
            Contact requestor
          </button>
        </div>
      }
    >
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <StatusBadge status={displayStatus} />
        {overdue && (
          <span className="badge bg-red-50 text-red-700 ring-1 ring-red-200">Overdue</span>
        )}
        {row.classification === 'project' && (
          <span className="badge bg-amber-50 text-amber-800 ring-1 ring-amber-200">Project</span>
        )}
        <button
          type="button"
          onClick={handleCopyStatusLink}
          disabled={!requesterLink}
          title={requesterLink ? 'A private page where the requester can follow progress' : 'The link is being prepared. Refresh in a minute.'}
          className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:border-amber-300 disabled:opacity-50"
        >
          <LinkIcon className="h-3.5 w-3.5" />
          Copy requester link
        </button>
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
                {displayText(row.description || row.improvement_description) || '—'}
              </p>
            </section>
            <SimilarSolvedRequests row={row} nameOf={participantName} />
            <div className="grid grid-cols-2 gap-4">
              <DetailField label="Assigned to" value={row.assignedTo || row.assigned_to || 'Unassigned'} />
              <DetailField
                label="Contributors"
                value={
                  normalizeParticipants(row?.participants)
                    .map((email) => participantName(email))
                    .join(', ') || '—'
                }
              />
              <DetailField
                label="Category"
                value={
                  row.categoryTag && row.categoryTag !== 'other'
                    ? row.categoryName || row.categoryTag
                    : UNCATEGORIZED_LABEL
                }
              />
              <DetailField label="Assigned by" value={row.assigned_by || '—'} />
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
              value={
                created instanceof Date && !Number.isNaN(created.getTime())
                  ? created.toLocaleDateString()
                  : fieldText(row.timestamp) || '—'
              }
              />
              <DetailField label="Due" value={due ? String(due).slice(0, 10) : '—'} />
              <DetailField
                label="SLA"
                value={
                  currentStatus === 'on_hold' || currentStatus === 'deferred'
                    ? 'Paused'
                    : overdue
                      ? 'Overdue'
                      : due
                        ? 'On track'
                        : 'No due date'
                }
              />
              {row.estimatedHours != null && Number(row.estimatedHours) > 0 && (
                <DetailField label="Est. hours" value={row.estimatedHours} />
              )}
            </div>
            {(pauseReason || row.deferralReviewDate || row.statusBeforePause) && (
              <section>
                <h3 className="section-label !mb-2">Pause</h3>
                <div className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap break-words rounded-xl bg-slate-50 border border-slate-100 p-4 space-y-1">
                  {fieldText(row.statusBeforePause) && <p>Resume to {fieldText(row.statusBeforePause)}.</p>}
                  {fieldText(row.deferralReviewDate) && <p>Review date {fieldText(row.deferralReviewDate).slice(0, 10)}.</p>}
                  {fieldText(pauseReason) && <p>{fieldText(pauseReason)}</p>}
                </div>
              </section>
            )}
            {(row.needsClarification || row.needsRework) && (
              <section>
                <h3 className="section-label !mb-2">Flags</h3>
                <p className="text-sm text-slate-700 leading-relaxed break-words">
                  {[row.needsClarification ? 'Needs clarification' : '', row.needsRework ? 'Needs rework' : ''].filter(Boolean).join(' · ')}
                  {fieldText(row.flagReason) ? `. ${fieldText(row.flagReason)}` : ''}
                </p>
              </section>
            )}
            <RequestAttachmentsSection
              row={row}
              canEdit={canEditWorkflow}
              currentUser={currentUser}
              onChanged={reloadActivity}
            />
            {(row.assignee_notes || row.assigneeNotes) && (
              <section>
                <h3 className="section-label !mb-2">Assignment note</h3>
                <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap rounded-xl bg-amber-50 border border-amber-100 p-4">
                  {fieldText(row.assignee_notes || row.assigneeNotes)}
                </p>
              </section>
            )}
            {row.observation && (
              <section>
                <h3 className="section-label !mb-2">Closing observation</h3>
                <p className="text-sm text-slate-700 leading-relaxed rounded-xl bg-slate-50 border border-slate-100 p-4 whitespace-pre-wrap">
                  {fieldText(row.observation)}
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
                      {saving && <ButtonSpinner />}
                      {saving ? 'Saving…' : 'Save documentation'}
                    </button>
                  </div>
                ) : (
                  <ImplementationDocumentationView value={implDocs} compactEmpty />
                )}
              </section>
            )}
          </div>
        )}

        {section === 'workflow' && (
          <div className="space-y-6">
            {!canEditWorkflow && (
              <p className="text-xs text-slate-500 bg-slate-50 border border-slate-100 rounded-xl px-3 py-2">
                You can view this workflow. Assigning and status updates require Member or Administrator.
              </p>
            )}

            <section>
              <h3 className="text-sm font-semibold text-slate-800 mb-2">Category</h3>
              <select
                value={typeof categoryTag === 'string' ? categoryTag : ''}
                onChange={(e) => setCategoryTag(e.target.value)}
                className="form-input mb-2"
                disabled={!canEditWorkflow || saving}
              >
                <option value="">{UNCATEGORIZED_LABEL}</option>
                {categories.filter((item) => item?.tag && item.tag !== 'other').map((item) => (
                  <option key={item.tag} value={item.tag}>{displayText(item.name) || item.tag}</option>
                ))}
                {categoryTag && !selectedCategory && (
                  <option value={categoryTag}>{`${displayText(row?.categoryName) || categoryTag} (retired)`}</option>
                )}
              </select>
              <p className="text-xs text-slate-500 mb-2">
                Optional. A request left as Other is still counted for administrators until a category is chosen.
              </p>
              <button
                type="button"
                className="btn-secondary w-full mb-4"
                onClick={handleSaveCategory}
                disabled={!canEditWorkflow || saving}
              >
                {saving && <ButtonSpinner />}
                {saving ? 'Saving…' : 'Save category'}
              </button>
              <h3 className="text-sm font-semibold text-slate-800 mb-2">Assign owner</h3>
              <select
                value={fieldText(assignTo)}
                onChange={(e) => setAssignTo(e.target.value)}
                className="form-input mb-2"
                disabled={!canEditWorkflow || saving}
              >
                <option value="">Select assignee…</option>
                {teamOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
              {(fieldText(row.assignee_notes || row.assigneeNotes)) && (
                <p className="text-sm text-slate-700 whitespace-pre-wrap rounded-xl bg-amber-50 border border-amber-100 p-3 mb-2">
                  {fieldText(row.assignee_notes || row.assigneeNotes)}
                </p>
              )}
              <textarea
                rows={2}
                value={assignNotes}
                onChange={(e) => setAssignNotes(e.target.value)}
                className="form-input resize-y text-sm mb-2"
                placeholder="Handoff notes (optional)"
                disabled={!canEditWorkflow || saving}
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  className="btn-secondary w-full"
                  onClick={handleAssignToMe}
                  disabled={!canEditWorkflow || saving}
                >
                  Assign to me
                </button>
                <button
                  type="button"
                  className="btn-secondary w-full"
                  onClick={handleAssign}
                  disabled={!canEditWorkflow || saving}
                >
                  {saving && <ButtonSpinner />}
                  {saving ? 'Saving…' : 'Confirm assignment'}
                </button>
              </div>
            </section>

            <section className="pt-5 border-t border-slate-100">
              <h3 className="text-sm font-semibold text-slate-800 mb-1">Contributors (optional)</h3>
              <p className="text-xs text-slate-500 mb-2">
                Up to 4 other active Administrators or Members who contributed to solving this
                request. The owner above stays accountable for the SLA, and contributors are not
                notified.
              </p>
              <ParticipantPicker
                value={participants}
                options={participantSelectOptions}
                onAdd={(email) => setParticipants((current) => [...current, email])}
                onRemove={(email) =>
                  setParticipants((current) => current.filter((item) => item !== email))
                }
                disabled={!canEditWorkflow}
                saving={saving}
              />
              <button
                type="button"
                className="btn-secondary w-full mt-3"
                onClick={handleSaveParticipants}
                disabled={!canEditWorkflow || saving}
              >
                {saving && <ButtonSpinner />}
                {saving ? 'Saving…' : 'Save participants'}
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
                  <label htmlFor="closure-days" className="section-label">
                    {status === 'scoping' || status === 'wip' ? 'Days to complete *' : 'Days to complete (optional)'}
                  </label>
                  <input
                    id="closure-days"
                    type="number"
                    min={1}
                    max={90}
                    value={fieldText(closureDays)}
                    onChange={(e) => setClosureDays(e.target.value)}
                    className="form-input"
                    placeholder="14"
                    disabled={!canEditWorkflow || saving}
                  />
                  <p className="mt-1 text-[11px] text-slate-500">Changing this moves the due date. Other edits keep it.</p>
                </div>
              </div>
              {(status === 'solved' || status === 'on_hold' || status === 'deferred' || (currentStatus === 'solved' && status === 'wip')) && (
                <div className="mt-4 rounded-xl border border-amber-100 bg-amber-50/40 p-4">
                  <label className="section-label">
                    {status === 'solved' ? 'Observation *' : 'Reason *'}
                  </label>
                  <textarea
                    rows={6}
                    value={fieldText(observation)}
                    onChange={(e) => setObservation(e.target.value)}
                    className="form-input resize-y min-h-[9rem]"
                    placeholder={
                      status === 'solved'
                        ? 'What was done, and how was the request solved?'
                        : currentStatus === 'solved' && status === 'wip'
                          ? 'Why is this solved request being reopened?'
                          : 'Why is this request on hold or deferred?'
                    }
                    disabled={!canEditWorkflow || saving}
                  />
                  {status === 'deferred' && (
                    <div className="mt-3">
                      <label className="section-label">Review date</label>
                      <input
                        type="date"
                        value={deferralReviewDate}
                        onChange={(e) => setDeferralReviewDate(e.target.value)}
                        className="form-input"
                        disabled={!canEditWorkflow || saving}
                      />
                    </div>
                  )}
                </div>
              )}

              <section className="pt-5 border-t border-slate-100 space-y-3">
                <h3 className="text-sm font-semibold text-slate-800">Clarification and rework</h3>
                <label className="flex items-center gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={needsClarification}
                    onChange={(e) => setNeedsClarification(e.target.checked)}
                    disabled={!canEditWorkflow || saving}
                  />
                  Needs clarification
                </label>
                <label className="flex items-center gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={needsRework}
                    onChange={(e) => setNeedsRework(e.target.checked)}
                    disabled={!canEditWorkflow || saving}
                  />
                  Needs rework
                </label>
                <textarea
                  rows={3}
                  value={fieldText(flagReason)}
                  onChange={(e) => setFlagReason(e.target.value)}
                  className="form-input resize-y min-h-[5rem]"
                  placeholder="Why this flag is on (optional)"
                  disabled={!canEditWorkflow || saving}
                />
                <button
                  type="button"
                  className="btn-secondary w-full"
                  onClick={handleFlags}
                  disabled={!canEditWorkflow || saving}
                >
                  Save flags
                </button>
              </section>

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
            </section>
          </div>
        )}

        {section === 'notes' && (
          <SectionErrorBoundary label="Notes" resetKey={row.id}>
          <div className="space-y-5">
            <RequestNotesSection
              row={row}
              canEdit={canEditWorkflow}
              currentUser={currentUser}
              onChanged={reloadActivity}
            />
            <RequestTimeSection
              row={row}
              canEdit={canEditWorkflow}
              currentUser={currentUser}
              onChanged={reloadActivity}
            />
          </div>
          </SectionErrorBoundary>
        )}

        {section === 'messages' && (
          <SectionErrorBoundary label="Messages" resetKey={row.id}>
          <div className="space-y-5">
            <div>
              <h3 className="text-sm font-semibold text-slate-800">Follow-ups</h3>
              <p className="text-sm text-slate-500 mt-0.5 leading-relaxed">
                Messages sent to the requestor, and whether delivery was queued.
              </p>
            </div>
            <RequestMessageHistory row={row} reloadKey={messageReload} />
            {canEditWorkflow && (
              <RequestInquiries
                embedded
                row={row}
                onClose={() => {}}
                onSent={() => {
                  setMessageReload((n) => n + 1);
                  reloadActivity();
                }}
              />
            )}
          </div>
          </SectionErrorBoundary>
        )}

        {section === 'activity' && (
          <SectionErrorBoundary label="Activity" resetKey={row.id}>
          <div className="space-y-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-800">Request history</h3>
              <p className="text-sm text-slate-500 mt-0.5 leading-relaxed">
                Intake, assignment, status, comments, time, messages, files, and documentation.
              </p>
            </div>
            <ActivityTimeline
              items={visibleActivity}
              loading={activityLoading}
              error={activityError}
              hasMore={activity.length > activityLimit}
              onLoadMore={() => setActivityLimit((count) => count + 30)}
            />
          </div>
          </SectionErrorBoundary>
        )}
      </div>
    </SidePanel>
  );
}
