import React, { useState } from "react";
import MultiSelect from "../../../utils/MultiSelect";
import { collection, doc, serverTimestamp, writeBatch } from "firebase/firestore";
import { db } from "../../../../firebaseConfig";
import { useAuth } from "../../../hooks/AuthContext";
import { MEMBERS, PROJECT_STATUSES, PRIORITIES } from "../../../constants/projectConstants";
import { validateForm, dueDateNotInPast } from "../../../utils/validateForm";
import { bumpAppMetrics, projectStatusDeltas } from "../../../lib/firestore/metrics";
import ModalFormSection from "../../../components/shared/ModalFormSection";
import ModalAlert from "../../../components/shared/ModalAlert";

function EditProject({ setIsEditModalOpen, project, onSuccess }) {
  const [isLoading, setIsLoading] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [errors, setErrors] = useState({});
  const [formData, setFormData] = useState({
    projectName: project.projectName,
    projectLeads: project.projectLeads,
    projectTeam: project.projectTeam,
    projectMembers: project.projectAssignees,
    projectPriority: project.projectPriority,
    projectDueDate: project.projectDueDate,
    projectStatus: project.projectStatus,
    projectDescription: project.projectDescription,
    projectStakeholders: project.projectStakeholders,
    tagName: project.tagName,
  });
  const { currentUser } = useAuth();

  const validationRules = [
    { field: "projectName", label: "Project Name", maxLength: 60 },
    { field: "projectLeads", label: "Project Lead(s)", type: "array" },
    { field: "projectMembers", label: "Project Members", type: "array" },
    { field: "projectTeam", label: "Project Team" },
    { field: "projectDueDate", label: "Due Date", type: "date", custom: dueDateNotInPast },
    { field: "projectDescription", label: "Description", maxLength: 1200 },
    { field: "projectStakeholders", label: "Stakeholders" },
  ];

  const handleProjectLeadsChange = (selectedValues) => {
    setFormData((prev) => ({ ...prev, projectLeads: selectedValues }));
  };

  const handleProjectMembersChange = (selectedValues) => {
    setFormData((prev) => ({ ...prev, projectMembers: selectedValues }));
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: "" }));
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    setIsSuccess(false);
    setErrors({});

    const { isValid, errors: validationErrors } = validateForm(formData, validationRules);
    if (!isValid) {
      setErrors(validationErrors);
      setIsLoading(false);
      return;
    }

    try {
      const batch = writeBatch(db);
      const projectRef = doc(db, "projects", project.id);
      batch.update(projectRef, {
        projectName: formData.projectName,
        projectLeads: formData.projectLeads,
        projectTeam: formData.projectTeam,
        projectAssignees: formData.projectMembers,
        projectPriority: formData.projectPriority,
        projectDueDate: formData.projectDueDate,
        projectStatus: formData.projectStatus,
        projectDescription: formData.projectDescription,
        projectStakeholders: formData.projectStakeholders,
        tagName: formData.tagName,
        updatedAt: serverTimestamp(),
      });

      bumpAppMetrics(batch, projectStatusDeltas(project.projectStatus, formData.projectStatus));

      const historyRef = doc(collection(db, "projects", project.id, "history"));
      batch.set(historyRef, {
        event: "Project Updated",
        from: project.projectStatus,
        to: formData.projectStatus,
        user: currentUser?.email,
        timestamp: serverTimestamp(),
      });

      await batch.commit();
      setIsSuccess(true);
      onSuccess?.({
        ...project,
        ...formData,
        projectAssignees: formData.projectMembers,
      });
      setTimeout(() => {
        setIsSuccess(false);
        setIsEditModalOpen(false);
      }, 900);
    } catch {
      setErrors({ _form: "Failed to update project. Please try again." });
    } finally {
      setIsLoading(false);
    }
  };

  const fieldError = (field) =>
    errors[field] ? <span className="text-xs text-red-500 mt-1 block">{errors[field]}</span> : null;

  return (
    <form id="edit-project-form" onSubmit={handleFormSubmit} className="space-y-1">
      <ModalAlert type="error" message={errors._form} />
      <ModalAlert type="success" message={isSuccess ? 'Project updated successfully.' : null} />

      <ModalFormSection title="Basics">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="projectName" className="section-label">Project name *</label>
            <input
              type="text"
              name="projectName"
              id="projectName"
              value={formData.projectName}
              onChange={handleInputChange}
              maxLength={60}
              className="form-input"
            />
            {fieldError("projectName")}
          </div>
          <div>
            <label className="section-label">Project lead(s) *</label>
            <MultiSelect
              items={MEMBERS}
              placeholder="Search…"
              value={formData.projectLeads}
              onChange={handleProjectLeadsChange}
            />
            {fieldError("projectLeads")}
          </div>
        </div>
      </ModalFormSection>

      <ModalFormSection title="Team">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="section-label">Assignees *</label>
            <MultiSelect
              items={MEMBERS}
              placeholder="Search…"
              value={formData.projectMembers}
              onChange={handleProjectMembersChange}
            />
            {fieldError("projectMembers")}
          </div>
          <div>
            <label htmlFor="projectTeam" className="section-label">Team owner *</label>
            <input
              type="text"
              name="projectTeam"
              id="projectTeam"
              value={formData.projectTeam}
              onChange={handleInputChange}
              className="form-input"
            />
            {fieldError("projectTeam")}
          </div>
          <div className="md:col-span-2">
            <label htmlFor="projectStakeholders" className="section-label">External stakeholders</label>
            <input
              type="text"
              name="projectStakeholders"
              id="projectStakeholders"
              value={formData.projectStakeholders}
              onChange={handleInputChange}
              className="form-input"
              placeholder="Comma-separated emails"
            />
          </div>
        </div>
      </ModalFormSection>

      <ModalFormSection title="Schedule & status">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label htmlFor="projectDueDate" className="section-label">Due date *</label>
            <input
              type="date"
              name="projectDueDate"
              id="projectDueDate"
              value={formData.projectDueDate}
              onChange={handleInputChange}
              className="form-input"
            />
            {fieldError("projectDueDate")}
          </div>
          <div>
            <label htmlFor="projectPriority" className="section-label">Priority</label>
            <select
              name="projectPriority"
              id="projectPriority"
              value={formData.projectPriority}
              onChange={handleInputChange}
              className="form-input"
            >
              {PRIORITIES.map((p) => (
                <option key={p.value} value={p.value}>{p.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="projectStatus" className="section-label">Status</label>
            <select
              name="projectStatus"
              id="projectStatus"
              value={formData.projectStatus}
              onChange={handleInputChange}
              className="form-input"
            >
              {PROJECT_STATUSES.map((s) => (
                <option key={s.value} value={s.value}>{s.label}</option>
              ))}
            </select>
          </div>
        </div>
      </ModalFormSection>

      <ModalFormSection title="Description">
        <textarea
          name="projectDescription"
          id="projectDescription"
          value={formData.projectDescription}
          onChange={handleInputChange}
          rows={5}
          maxLength={1200}
          className="form-input resize-y min-h-[120px]"
        />
        <span className="text-xs text-slate-400 block text-right mt-1">
          {formData.projectDescription.length} / 1200
        </span>
        {fieldError("projectDescription")}
      </ModalFormSection>

      <input type="submit" className="hidden" disabled={isLoading} />
    </form>
  );
}

export default EditProject;
