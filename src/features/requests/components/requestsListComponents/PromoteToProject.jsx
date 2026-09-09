import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { RocketLaunchIcon } from '@heroicons/react/24/outline';
import ModalShell from '../../../../components/shared/ModalShell';
import ModalFooter from '../../../../components/shared/ModalFooter';
import ModalAlert from '../../../../components/shared/ModalAlert';
import { convertToProject } from '../../../../lib/taskService';
import { PHASE_TEMPLATES, getTemplateById } from '../../../../constants/phaseTemplates';
import { useAuth } from '../../../../hooks/AuthContext';
import { getRequestDueDate } from '../../../../utils/requestUtils';

function deriveDefaultName(request) {
  return (
    request?.title ||
    request?.improvement_description?.trim()?.slice(0, 80) ||
    `Task ${request?.row_id || request?.id?.slice(0, 8) || ''}`
  );
}

export default function PromoteToProject({ onClose, row, onSuccess }) {
  const { currentUser } = useAuth();
  const navigate = useNavigate();
  const [templateId, setTemplateId] = useState('standard-delivery');
  const [projectName, setProjectName] = useState(() => deriveDefaultName(row));
  const [projectDueDate, setProjectDueDate] = useState(getRequestDueDate(row) || '');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [result, setResult] = useState(null);

  const template = getTemplateById(templateId);
  const alreadyLinked = row?.isProject || row?.linkedProjectId || row?.projectId;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);
    try {
      const task = {
        ...row,
        title: projectName,
        dueDate: projectDueDate ? new Date(projectDueDate) : row.dueDate,
      };
      const res = await convertToProject({
        task,
        userId: currentUser?.email || currentUser?.uid,
        projectManager: row.assignedTo || row.assigned_to || currentUser?.email,
        teamMembers: [],
        templatePhases: template?.phases,
      });
      setResult(res);
      onSuccess?.(res);
    } catch (err) {
      setError(err.message || 'Failed to create project from task');
    } finally {
      setIsLoading(false);
    }
  };

  if (alreadyLinked) {
    return (
      <ModalShell
        isOpen
        title="Already linked"
        onClose={onClose}
        size="sm"
        footer={
          <ModalFooter onCancel={onClose}>
            <button
              type="button"
              className="btn-primary"
              onClick={() =>
                navigate(
                  row.projectId || row.linkedProjectId
                    ? `/projects/${row.projectId || row.linkedProjectId}`
                    : '/projects'
                )
              }
            >
              Open project hub
            </button>
          </ModalFooter>
        }
      >
        <p className="text-sm text-slate-600">This task is already linked to a project.</p>
      </ModalShell>
    );
  }

  if (result) {
    return (
      <ModalShell
        isOpen
        title="Project created"
        onClose={onClose}
        size="sm"
        footer={
          <ModalFooter onCancel={onClose} cancelLabel="Stay on tasks">
            <button
              type="button"
              className="btn-primary"
              onClick={() => navigate(`/projects/${result.projectId}`)}
            >
              Open project hub
            </button>
          </ModalFooter>
        }
      >
        <p className="text-sm text-slate-600">
          <strong>{result.projectName}</strong> was created from this task.
          {row.suggestConversion && row.conversionCriteriaMet?.length > 0 && (
            <span className="block mt-2 text-xs text-amber-700">
              Criteria met: {row.conversionCriteriaMet.join(', ')}
            </span>
          )}
        </p>
      </ModalShell>
    );
  }

  return (
    <ModalShell
      isOpen
      onClose={onClose}
      icon={RocketLaunchIcon}
      context={row.row_id || row.id?.slice(0, 8)}
      title="Convert to project"
      subtitle="Creates a linked project per Sun King conversion rules"
      size="md"
      footer={
        <ModalFooter
          onCancel={onClose}
          submitForm="promote-project-form"
          submitLabel={isLoading ? 'Creating…' : 'Create project'}
          loading={isLoading}
        />
      }
    >
      <form id="promote-project-form" onSubmit={handleSubmit} className="space-y-4">
        {(row.suggestConversion || row.conversionCriteriaMet?.length > 0) && (
          <div className="rounded-xl bg-amber-50 border border-amber-100 px-3 py-2 text-xs text-amber-900">
            Suggested for conversion
            {row.conversionCriteriaMet?.length
              ? ` — met: ${row.conversionCriteriaMet.join(', ')}`
              : ''}
          </div>
        )}

        <div>
          <label className="form-label">Project name</label>
          <input
            type="text"
            className="form-input w-full"
            value={projectName}
            onChange={(e) => setProjectName(e.target.value)}
            maxLength={120}
            required
          />
        </div>

        <div>
          <label className="form-label">Target due date</label>
          <input
            type="date"
            className="form-input w-full"
            value={projectDueDate}
            onChange={(e) => setProjectDueDate(e.target.value)}
          />
        </div>

        <div>
          <label className="form-label">Phase template (optional UI hint)</label>
          <select
            className="form-input w-full"
            value={templateId}
            onChange={(e) => setTemplateId(e.target.value)}
          >
            {PHASE_TEMPLATES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} — {t.description}
              </option>
            ))}
          </select>
          <ul className="mt-2 text-xs text-slate-500 space-y-0.5">
            {template.phases.map((p) => (
              <li key={p.templateKey}>
                {p.order}. {p.phaseName}
              </li>
            ))}
          </ul>
        </div>

        {error && <ModalAlert type="error" message={error} />}
      </form>
    </ModalShell>
  );
}
