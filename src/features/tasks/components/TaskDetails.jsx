import React from 'react';
import { useProjectName } from '../../../hooks/useProjectName';
import { formatArrayData, formatTimestamp } from '../../../utils/statusHelpers';
import StatusBadge from '../../../components/shared/StatusBadge';
import ModalFormSection from '../../../components/shared/ModalFormSection';
import EmptyState from '../../../components/EmptyState';

function TaskDetails({ phase }) {
  const projectName = useProjectName(phase?.projectId);
  const phaseTasks = Array.isArray(phase?.phaseTasks) ? phase.phaseTasks : [];

  if (!phase) return null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge status={phase.phaseStatus} />
        <span className="badge-priority">{phase.phasePriority || 'Medium'}</span>
      </div>

      <ModalFormSection title="Summary">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <DetailField label="Phase name" value={phase.phaseName} />
          <DetailField label="Project" value={projectName || '—'} />
          <DetailField label="Due date" value={phase.phaseDueDate || '—'} />
          <DetailField label="Assignees" value={formatArrayData(phase.phaseAssignees)} />
          <DetailField label="Work packages" value={phaseTasks.length} />
          <DetailField label="Created" value={formatTimestamp(phase.createdAt)} />
        </div>
      </ModalFormSection>

      {phase.phaseDescription && (
        <ModalFormSection title="Description">
          <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap rounded-xl bg-slate-50 border border-slate-100 p-4">
            {phase.phaseDescription}
          </p>
        </ModalFormSection>
      )}

      <ModalFormSection title="Work packages in this phase">
        {phaseTasks.length === 0 ? (
          <EmptyState
            title="No work packages"
            description="Tasks linked to this phase will appear here."
          />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-100">
            <table className="data-table text-sm">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Status</th>
                  <th>Added</th>
                </tr>
              </thead>
              <tbody>
                {phaseTasks.map((task) => (
                  <tr key={task.taskId || task.id || task.taskName}>
                    <td className="font-medium text-slate-800">{task.taskName || '—'}</td>
                    <td><StatusBadge status={task.taskStatus} /></td>
                    <td className="text-slate-500">
                      {task.addedAt || formatTimestamp(task.createdAt) || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </ModalFormSection>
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

export default TaskDetails;
