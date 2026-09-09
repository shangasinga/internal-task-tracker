import React, { useState } from 'react';
import MultiSelect from '../../../utils/MultiSelect';
import SingleSelect from '../../../utils/SingleSelect';
import { useProjectName } from '../../../hooks/useProjectName';
import { useProjectsArrayObjectMap } from '../../../hooks/phaseHooks/useProjectsMap';
import { doc, getDoc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { db } from '../../../../firebaseConfig';
import { useAuth } from '../../../hooks/AuthContext';
import { useActiveUsers, usersToSelectOptions } from '../../../hooks/useActiveUsers';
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

function EditTask({ setIsEditModalOpen, phase, onSuccess }) {
  const [isLoading, setIsLoading] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const projectName = useProjectName(phase.projectId);
  const projects = useProjectsArrayObjectMap();
  const { currentUser } = useAuth();
  const { data: activeUsers = [] } = useActiveUsers();
  const memberOptions = usersToSelectOptions(activeUsers);

  const [formData, setFormData] = useState({
    phaseName: phase.phaseName || '',
    phaseStatus: phase.phaseStatus || 'Open',
    phaseAssignees: phase.phaseAssignees || [],
    phasePriority: phase.phasePriority || 'Medium',
    phaseDescription: phase.phaseDescription || '',
    phaseDueDate: phase.phaseDueDate || '',
    projectId: phase.projectId || '',
    projectName: '',
  });

  const currentProject =
    projects.find((p) => p.value === formData.projectId) ||
    { value: formData.projectId, label: projectName || 'Selected project' };

  const handlePhaseAssigneesChange = (selectedValues) => {
    setFormData((prev) => ({ ...prev, phaseAssignees: selectedValues }));
  };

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

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    setIsSuccess(false);
    setErrorMsg('');

    const required = [
      ['phaseName', 'Phase name'],
      ['phaseStatus', 'Phase status'],
      ['phaseAssignees', 'Phase assignees'],
      ['phasePriority', 'Phase priority'],
      ['phaseDescription', 'Phase description'],
      ['phaseDueDate', 'Phase due date'],
      ['projectId', 'Project'],
    ];
    for (const [field, label] of required) {
      const val = formData[field];
      if (!val || (Array.isArray(val) && val.length === 0)) {
        setErrorMsg(`${label} is required.`);
        setIsLoading(false);
        return;
      }
    }

    const dueDate = new Date(formData.phaseDueDate);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (dueDate < today) {
      setErrorMsg('Due date must be today or later.');
      setIsLoading(false);
      return;
    }

    try {
      const phaseRef = doc(db, 'projectPhases', phase.id);
      await updateDoc(phaseRef, {
        ...formData,
        updateBy: currentUser?.email,
        updatedAt: serverTimestamp(),
      });

      const projectRef = doc(db, 'projects', formData.projectId);
      const projectSnapshot = await getDoc(projectRef);
      if (projectSnapshot.exists() && formData.phaseStatus !== phase.phaseStatus) {
        const projectData = projectSnapshot.data();
        const updatedPhases = (projectData.projectPhases || []).map((p) =>
          p.phaseId === phase.id
            ? {
                ...p,
                phaseId: phase.id,
                phaseName: formData.phaseName,
                phaseStatus: formData.phaseStatus,
                phaseDueDate: formData.phaseDueDate,
              }
            : p
        );
        await updateDoc(projectRef, {
          projectPhases: updatedPhases,
          updatedBy: currentUser?.email,
          updatedAt: serverTimestamp(),
        });
      }

      setIsSuccess(true);
      onSuccess?.({ ...phase, ...formData });
      setTimeout(() => {
        setIsSuccess(false);
        setIsEditModalOpen(false);
      }, 900);
    } catch (err) {
      console.error(err);
      setErrorMsg('Failed to update phase. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <form id="edit-phase-form" onSubmit={handleFormSubmit} className="space-y-1">
      <ModalAlert type="error" message={errorMsg || null} />
      <ModalAlert type="success" message={isSuccess ? 'Phase updated successfully.' : null} />

      <ModalFormSection title="Basics">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="phaseName" className="section-label">Phase name *</label>
            <input
              type="text"
              name="phaseName"
              id="phaseName"
              value={formData.phaseName}
              onChange={handleInputChange}
              maxLength={80}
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
            <label htmlFor="phaseStatus" className="section-label">Status *</label>
            <select
              name="phaseStatus"
              id="phaseStatus"
              value={formData.phaseStatus}
              onChange={handleInputChange}
              className="form-input"
            >
              {STATUSES.map((s) => (
                <option key={s.value} value={s.value}>{s.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="phasePriority" className="section-label">Priority *</label>
            <select
              name="phasePriority"
              id="phasePriority"
              value={formData.phasePriority}
              onChange={handleInputChange}
              className="form-input"
            >
              {PRIORITIES.map((p) => (
                <option key={p.value} value={p.value}>{p.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="phaseDueDate" className="section-label">Due date *</label>
            <input
              type="date"
              name="phaseDueDate"
              id="phaseDueDate"
              value={formData.phaseDueDate}
              onChange={handleInputChange}
              className="form-input"
            />
          </div>
        </div>
      </ModalFormSection>

      <ModalFormSection title="Team">
        <label className="section-label">Assignees *</label>
        <MultiSelect
          items={memberOptions}
          placeholder="Search people…"
          value={formData.phaseAssignees}
          onChange={handlePhaseAssigneesChange}
        />
      </ModalFormSection>

      <ModalFormSection title="Description">
        <textarea
          name="phaseDescription"
          id="phaseDescription"
          value={formData.phaseDescription}
          onChange={handleInputChange}
          rows={5}
          maxLength={1200}
          className="form-input resize-y min-h-[120px]"
        />
        <span className="text-xs text-slate-400 block text-right mt-1">
          {formData.phaseDescription.length} / 1200
        </span>
      </ModalFormSection>

      <input type="submit" className="hidden" disabled={isLoading} />
    </form>
  );
}

export default EditTask;
