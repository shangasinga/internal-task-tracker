import React, { useMemo, useState } from 'react';
import SingleSelect from '../../../utils/SingleSelect';
import { useProjectName } from '../../../hooks/useProjectName';
import { useProjectsArrayObjectMap } from '../../../hooks/phaseHooks/useProjectsMap';
import { doc, getDoc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { db } from '../../../../firebaseConfig';
import { useAuth } from '../../../hooks/AuthContext';
import { usePhaseName } from '../../../hooks/taskHooks/usePhaseName';
import { usePhasesMap } from '../../../hooks/phaseHooks/usePhasesMap';
import ModalFormSection from '../../../components/shared/ModalFormSection';
import ModalAlert from '../../../components/shared/ModalAlert';

const STATUSES = [
  { value: 'Open', label: 'Open' },
  { value: 'Completed', label: 'Completed' },
  { value: 'In-Progress', label: 'In Progress' },
  { value: 'In-Review', label: 'In Review' },
  { value: 'Archived', label: 'Archived' },
];

const PRIORITIES = [
  { value: 'Low', label: 'Low' },
  { value: 'Medium', label: 'Medium' },
  { value: 'High', label: 'High' },
  { value: 'Critical', label: 'Critical' },
];

function EditSubTask({ setIsEditModalOpen, task, onSuccess }) {
  const [isLoading, setIsLoading] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const projectName = useProjectName(task.projectId);
  const phaseName = usePhaseName(task.phaseId);
  const projects = useProjectsArrayObjectMap();
  const phases = usePhasesMap();
  const { currentUser } = useAuth();

  const [formData, setFormData] = useState({
    taskName: task.taskName || '',
    taskStatus: task.taskStatus || 'Open',
    taskPriority: task.taskPriority || 'Medium',
    taskDescription: task.taskDescription || '',
    projectId: task.projectId || '',
    phaseId: task.phaseId || '',
    projectName: '',
    phaseName: '',
  });

  const phasesForProject = useMemo(() => {
    if (!formData.projectId || !Array.isArray(phases)) return phases || [];
    const filtered = phases.filter((p) => !p.projectId || p.projectId === formData.projectId);
    return filtered.length ? filtered : phases;
  }, [phases, formData.projectId]);

  const currentProject =
    projects.find((p) => p.value === formData.projectId) ||
    { value: formData.projectId, label: projectName || 'Selected project' };

  const currentPhase =
    (phasesForProject || []).find((p) => p.value === formData.phaseId) ||
    { value: formData.phaseId, label: phaseName || 'Selected phase' };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (errorMsg) setErrorMsg('');
  };

  const handleProjectChange = (selectedProject) => {
    setFormData((prev) => ({
      ...prev,
      projectId: selectedProject?.value || '',
      projectName: selectedProject?.label || '',
    }));
  };

  const handlePhaseChange = (selectedPhase) => {
    setFormData((prev) => ({
      ...prev,
      phaseId: selectedPhase?.value || '',
      phaseName: selectedPhase?.label || '',
    }));
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    setIsSuccess(false);
    setErrorMsg('');

    const required = [
      ['taskName', 'Task name'],
      ['taskStatus', 'Task status'],
      ['taskPriority', 'Task priority'],
      ['taskDescription', 'Task description'],
      ['phaseId', 'Phase'],
      ['projectId', 'Project'],
    ];
    for (const [field, label] of required) {
      if (!formData[field]) {
        setErrorMsg(`${label} is required.`);
        setIsLoading(false);
        return;
      }
    }

    try {
      const taskRef = doc(db, 'phaseTasks', task.id);
      await updateDoc(taskRef, {
        ...formData,
        updateBy: currentUser?.email,
        updatedAt: serverTimestamp(),
      });

      const phaseRef = doc(db, 'projectPhases', formData.phaseId);
      const phaseSnapshot = await getDoc(phaseRef);
      if (phaseSnapshot.exists() && formData.taskStatus !== task.taskStatus) {
        const phaseData = phaseSnapshot.data();
        const updatedTasks = (phaseData.phaseTasks || []).map((t) =>
          t.taskId === task.id || t.phaseId === task.id
            ? {
                ...t,
                taskId: task.id,
                taskName: formData.taskName,
                taskStatus: formData.taskStatus,
              }
            : t
        );
        await updateDoc(phaseRef, {
          phaseTasks: updatedTasks,
          updatedBy: currentUser?.email,
          updatedAt: serverTimestamp(),
        });
      }

      setIsSuccess(true);
      onSuccess?.({ ...task, ...formData });
      setTimeout(() => {
        setIsSuccess(false);
        setIsEditModalOpen(false);
      }, 900);
    } catch (err) {
      console.error(err);
      setErrorMsg('Failed to update work package. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <form id="edit-work-package-form" onSubmit={handleFormSubmit} className="space-y-1">
      <ModalAlert type="error" message={errorMsg || null} />
      <ModalAlert type="success" message={isSuccess ? 'Work package updated successfully.' : null} />

      <ModalFormSection title="Basics">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="taskName" className="section-label">Task name *</label>
            <input
              type="text"
              name="taskName"
              id="taskName"
              value={formData.taskName}
              onChange={handleInputChange}
              maxLength={120}
              className="form-input"
            />
          </div>
          <div>
            <label className="section-label">Project *</label>
            <SingleSelect
              items={projects}
              placeholder="Choose a project…"
              value={currentProject}
              onChange={handleProjectChange}
            />
          </div>
        </div>
      </ModalFormSection>

      <ModalFormSection title="Schedule & status">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label htmlFor="taskStatus" className="section-label">Status *</label>
            <select
              name="taskStatus"
              id="taskStatus"
              value={formData.taskStatus}
              onChange={handleInputChange}
              className="form-input"
            >
              {STATUSES.map((s) => (
                <option key={s.value} value={s.value}>{s.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="taskPriority" className="section-label">Priority *</label>
            <select
              name="taskPriority"
              id="taskPriority"
              value={formData.taskPriority}
              onChange={handleInputChange}
              className="form-input"
            >
              {PRIORITIES.map((p) => (
                <option key={p.value} value={p.value}>{p.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="section-label">Phase *</label>
            <SingleSelect
              items={phasesForProject}
              placeholder="Choose a phase…"
              value={currentPhase}
              onChange={handlePhaseChange}
            />
          </div>
        </div>
      </ModalFormSection>

      <ModalFormSection title="Description">
        <textarea
          name="taskDescription"
          id="taskDescription"
          value={formData.taskDescription}
          onChange={handleInputChange}
          rows={5}
          maxLength={1200}
          className="form-input resize-y min-h-[120px]"
        />
        <span className="text-xs text-slate-400 block text-right mt-1">
          {formData.taskDescription.length} / 1200
        </span>
      </ModalFormSection>

      <input type="submit" className="hidden" disabled={isLoading} />
    </form>
  );
}

export default EditSubTask;
