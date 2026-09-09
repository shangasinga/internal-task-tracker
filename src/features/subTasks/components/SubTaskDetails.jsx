import React from 'react';
import { useProjectName } from '../../../hooks/useProjectName';
import { usePhaseName } from '../../../hooks/taskHooks/usePhaseName';
import { formatTimestamp } from '../../../utils/statusHelpers';
import StatusBadge from '../../../components/shared/StatusBadge';
import ModalFormSection from '../../../components/shared/ModalFormSection';

function SubTaskDetails({ task }) {
  const projectName = useProjectName(task?.projectId);
  const phaseName = usePhaseName(task?.phaseId);

  if (!task) return null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge status={task.taskStatus} />
        <span className="badge-priority">{task.taskPriority || 'Medium'}</span>
      </div>

      <ModalFormSection title="Summary">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <DetailField label="Task name" value={task.taskName} />
          <DetailField label="Project" value={projectName || '—'} />
          <DetailField label="Phase" value={phaseName || '—'} />
          <DetailField label="Created by" value={task.addedBy || task.createdBy || '—'} />
          <DetailField label="Created" value={formatTimestamp(task.createdAt)} />
          <DetailField label="Due date" value={task.taskDueDate || '—'} />
        </div>
      </ModalFormSection>

      {task.taskDescription && (
        <ModalFormSection title="Description">
          <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap rounded-xl bg-slate-50 border border-slate-100 p-4">
            {task.taskDescription}
          </p>
        </ModalFormSection>
      )}
    </div>
  );
}

function DetailField({ label, value }) {
  return (
    <div>
      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">{label}</p>
      <p className="mt-0.5 text-sm font-medium text-slate-800 break-words">{value || '—'}</p>
    </div>
  );
}

export default SubTaskDetails;
