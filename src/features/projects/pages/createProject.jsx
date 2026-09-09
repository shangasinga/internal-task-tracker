import React, { useState } from 'react';
import { doc, collection, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db } from '../../../../firebaseConfig';
import { useAuth } from '../../../hooks/AuthContext';
import { bumpAppMetrics, projectStatusDeltas } from '../../../lib/firestore/metrics';
import { useActiveUsers, usersToSelectOptions } from '../../../hooks/useActiveUsers';
import SelectMultiValuesInputTag from '../../../utils/SelectMultiValuesInputTag';
import SelectInputWithOneValue from '../../../utils/SelectInputWithOneValue';
import FormPageShell from '../../../components/shared/FormPageShell';
import { Link } from 'react-router-dom';

const EMPTY = {
  projectName: '',
  projectLeads: [],
  projectMembers: [],
  projectPriority: '',
  projectStartDate: '',
  projectDueDate: '',
  projectStatus: '',
  projectTeam: '',
  projectDescription: '',
  projectType: '',
  projectBudget: '',
  referenceLinks: '',
  projectStakeholders: '',
};

const STATUSES = [
  { value: 'Open', label: 'Open' },
  { value: 'In-Progress', label: 'In progress' },
  { value: 'In-Review', label: 'In review' },
  { value: 'Completed', label: 'Completed' },
  { value: 'Archived', label: 'Archived' },
];

const PRIORITIES = [
  { value: 'Low', label: 'Low' },
  { value: 'Medium', label: 'Medium' },
  { value: 'High', label: 'High' },
  { value: 'Critical', label: 'Critical' },
];

const TEAMS = [
  { value: 'Functional', label: 'Functional' },
  { value: 'Technical', label: 'Technical' },
];

const TYPES = [
  { value: 'Technology', label: 'Technology' },
  { value: 'Process Improvement', label: 'Process improvement' },
  { value: 'Compliance / Regulatory', label: 'Compliance / regulatory' },
  { value: 'Customer Experience', label: 'Customer experience' },
  { value: 'Other', label: 'Other' },
];

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function NewProjects() {
  const [formData, setFormData] = useState(EMPTY);
  const [resetKey, setResetKey] = useState(0);
  const [isSuccess, setIsSuccess] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const { currentUser } = useAuth();
  const { data: activeUsers = [], isLoading: usersLoading } = useActiveUsers();
  const memberOptions = usersToSelectOptions(activeUsers);

  const setField = (name, value) => setFormData((prev) => ({ ...prev, [name]: value }));

  const flashError = (msg) => {
    setErrorMsg(msg);
    setTimeout(() => setErrorMsg(''), 2500);
  };

  const handleClearForm = () => {
    setFormData(EMPTY);
    setResetKey((k) => k + 1);
  };

  const generateProjectTagName = () => {
    const first = (formData.projectName || '').trim().charAt(0).toUpperCase() || 'P';
    const year = new Date().getFullYear();
    const seq = String(Math.floor(Math.random() * 900) + 100);
    return `${first}-${year}-${seq}`;
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    setErrorMsg('');

    if (!formData.projectName.trim()) {
      flashError('Project name is required');
      setIsLoading(false);
      return;
    }
    if (!formData.projectDescription.trim()) {
      flashError('Project description is required');
      setIsLoading(false);
      return;
    }
    if (!formData.projectLeads?.length) {
      flashError('At least one project lead is required');
      setIsLoading(false);
      return;
    }
    if (!formData.projectMembers?.length) {
      flashError('At least one team member is required');
      setIsLoading(false);
      return;
    }
    if (!formData.projectTeam) {
      flashError('Project team is required');
      setIsLoading(false);
      return;
    }
    if (!formData.projectDueDate) {
      flashError('Due date is required');
      setIsLoading(false);
      return;
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const due = new Date(formData.projectDueDate);
    if (today > due) {
      flashError('Due date cannot be earlier than today');
      setIsLoading(false);
      return;
    }
    if (formData.projectStartDate && new Date(formData.projectStartDate) > due) {
      flashError('Start date cannot be after the due date');
      setIsLoading(false);
      return;
    }

    const projectStatus = formData.projectStatus || 'Open';
    const projectPayload = {
      projectName: formData.projectName.trim(),
      projectLeads: formData.projectLeads,
      projectMembers: formData.projectMembers,
      projectAssignees: formData.projectMembers,
      projectManager: formData.projectLeads[0] || '',
      teamMembers: formData.projectMembers,
      projectStartDate: formData.projectStartDate || '',
      projectDueDate: formData.projectDueDate,
      targetEndDate: formData.projectDueDate,
      projectStakeholders: formData.projectStakeholders,
      projectTeam: formData.projectTeam,
      projectPriority: formData.projectPriority || 'Medium',
      projectStatus,
      phase: 'Planning',
      projectType: formData.projectType || 'Technology',
      projectBudget: formData.projectBudget || '',
      projectDescription: formData.projectDescription.trim(),
      attachments: (formData.referenceLinks || '')
        .split(',')
        .map((raw) => raw.trim())
        .filter(Boolean)
        .map((url) => ({ url })),
      tagName: generateProjectTagName(),
    };

    try {
      const projectRef = doc(collection(db, 'projects'));
      const batch = writeBatch(db);
      batch.set(projectRef, {
        ...projectPayload,
        projectCreationMonth: MONTHS[new Date().getMonth()],
        projectCreationYear: new Date().getFullYear(),
        stats: {
          phaseCount: 0,
          openPhases: 0,
          completedPhases: 0,
          overduePhases: 0,
          taskCount: 0,
        },
        addedBy: currentUser.email,
        createdAt: serverTimestamp(),
      });
      bumpAppMetrics(batch, {
        'projects.total': 1,
        ...projectStatusDeltas(null, projectStatus),
      });
      batch.set(doc(collection(projectRef, 'history')), {
        event: 'Project Created',
        from: '',
        to: `Status ${projectStatus}`,
        user: currentUser.email,
        timestamp: serverTimestamp(),
      });
      await batch.commit();
      setIsSuccess(true);
      setTimeout(() => setIsSuccess(false), 3000);
      handleClearForm();
    } catch (err) {
      console.error(err);
      flashError('Failed to create the project — please try again');
    } finally {
      setIsLoading(false);
    }
  };

  const pick = (field) => (item) => setField(field, item?.value || '');

  return (
    <FormPageShell
      title="New project"
      subtitle="Create a delivery project with manager, team, and timeline."
      success={isSuccess ? 'Project created successfully.' : ''}
      error={errorMsg}
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={handleClearForm}>
            Clear
          </button>
          <Link to="/projects" className="btn-secondary">
            Cancel
          </Link>
          <button type="submit" form="create-project-form" className="btn-primary" disabled={isLoading}>
            {isLoading ? 'Creating…' : 'Create project'}
          </button>
        </>
      }
    >
      <form id="create-project-form" onSubmit={handleFormSubmit} className="space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="form-label" htmlFor="projectName">Project name</label>
            <input
              id="projectName"
              className="form-input"
              maxLength={80}
              value={formData.projectName}
              onChange={(e) => setField('projectName', e.target.value)}
              placeholder="e.g. Salesforce data sync"
            />
          </div>
          <div>
            <label className="form-label">Type</label>
            <SelectInputWithOneValue
              key={`type-${resetKey}`}
              items={TYPES}
              placeholder="Select type…"
              onChange={pick('projectType')}
            />
          </div>
        </div>

        <div>
          <label className="form-label" htmlFor="projectDescription">Description</label>
          <textarea
            id="projectDescription"
            className="form-input"
            rows={4}
            maxLength={1200}
            value={formData.projectDescription}
            onChange={(e) => setField('projectDescription', e.target.value)}
            placeholder="What are we delivering and why?"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="form-label">Project lead(s)</label>
            <SelectMultiValuesInputTag
              key={`leads-${resetKey}`}
              items={memberOptions}
              maxSelected={3}
              placeholder={usersLoading ? 'Loading users…' : 'Select leads…'}
              onChange={(v) => setField('projectLeads', v || [])}
            />
          </div>
          <div>
            <label className="form-label">Team members</label>
            <SelectMultiValuesInputTag
              key={`members-${resetKey}`}
              items={memberOptions}
              placeholder={usersLoading ? 'Loading users…' : 'Select members…'}
              onChange={(v) => setField('projectMembers', v || [])}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="form-label">Team</label>
            <SelectInputWithOneValue
              key={`team-${resetKey}`}
              items={TEAMS}
              placeholder="Functional / Technical"
              onChange={pick('projectTeam')}
            />
          </div>
          <div>
            <label className="form-label">Priority</label>
            <SelectInputWithOneValue
              key={`priority-${resetKey}`}
              items={PRIORITIES}
              placeholder="Priority…"
              onChange={pick('projectPriority')}
            />
          </div>
          <div>
            <label className="form-label">Status</label>
            <SelectInputWithOneValue
              key={`status-${resetKey}`}
              items={STATUSES}
              placeholder="Status…"
              onChange={pick('projectStatus')}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="form-label" htmlFor="projectStartDate">Start date</label>
            <input
              id="projectStartDate"
              type="date"
              className="form-input"
              value={formData.projectStartDate}
              onChange={(e) => setField('projectStartDate', e.target.value)}
            />
          </div>
          <div>
            <label className="form-label" htmlFor="projectDueDate">Target end date</label>
            <input
              id="projectDueDate"
              type="date"
              className="form-input"
              value={formData.projectDueDate}
              onChange={(e) => setField('projectDueDate', e.target.value)}
              required
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="form-label" htmlFor="projectStakeholders">Stakeholders</label>
            <input
              id="projectStakeholders"
              className="form-input"
              value={formData.projectStakeholders}
              onChange={(e) => setField('projectStakeholders', e.target.value)}
              placeholder="Names or emails"
            />
          </div>
          <div>
            <label className="form-label" htmlFor="projectBudget">Budget (optional)</label>
            <input
              id="projectBudget"
              className="form-input"
              value={formData.projectBudget}
              onChange={(e) => setField('projectBudget', e.target.value)}
              placeholder="e.g. 15000"
            />
          </div>
        </div>

        <div>
          <label className="form-label" htmlFor="referenceLinks">Reference links</label>
          <input
            id="referenceLinks"
            className="form-input"
            value={formData.referenceLinks}
            onChange={(e) => setField('referenceLinks', e.target.value)}
            placeholder="Comma-separated URLs"
          />
        </div>
      </form>
    </FormPageShell>
  );
}

export default NewProjects;
