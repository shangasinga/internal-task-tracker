import React, { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import SelectMultiValuesInputTag from "../../../utils/SelectMultiValuesInputTag";
import SelectInputWithOneValue from "../../../utils/SelectInputWithOneValue";
import { useAuth } from "../../../hooks/AuthContext";
import { doc, arrayUnion, collection, getDoc, getDocs, increment, orderBy, query, serverTimestamp, writeBatch } from "firebase/firestore";
import { db } from "../../../../firebaseConfig";
import { useActiveUsers, usersToSelectOptions } from "../../../hooks/useActiveUsers";
import { PHASE_TEMPLATES } from "../../../constants/phaseTemplates";
import { applyPhaseTemplateToProject } from "../../../lib/firestore/promoteRequest";

function CreateTask() {
  const [searchParams] = useSearchParams();
  const preselectedProjectId = searchParams.get('projectId') || '';
  const [ isSuccess, setIsSuccess ] = useState(false);
  const [ error, setError ] = useState(false);
  const [ errorMsg, setErrorMsg ] = useState('');
  const [ projects, setProjects ] = useState([]);
  const [ isLoading, setIsLoading ] = useState(false);
  const [ resetKey, setResetKey ] = useState(0)
  const [ creationMode, setCreationMode ] = useState('single')
  const [ templateId, setTemplateId ] = useState('standard-delivery')
  const [ formData, setFormData ] = useState({
    phaseName: '',
    phaseStatus: '',
    phaseDueDate: '',
    phaseDescription: '',
    projectId: preselectedProjectId,
    phasePriority: '',
    phaseAssignees: []
  })
  const { currentUser } = useAuth();
  const { data: activeUsers = [], isLoading: usersLoading } = useActiveUsers();
  const memberOptions = usersToSelectOptions(activeUsers);

  const statuses = [
    { value: 'Open',  label: 'Open Phase' },
    { value: 'Completed',  label: 'Completed Phase' }, 
    { value: 'In-Progress',  label: 'Phase In Progress' },
    { value: 'In-Review',  label: 'Phase In Review' },
    { value: 'Archived',  label: 'Archived Phase' },
  ]

  const priorities = [
    { value: 'Low',  label: 'Low Priority' },
    { value: 'Medium',  label: 'Medium Priority' }, 
    { value: 'High',  label: 'High Priority' },
    { value: 'Critical',  label: 'Critical Priority' },
  ]

  useEffect(() => {
    const fetchProjectsFromCollection = async () => {
      try{
        const projectRef = collection(db, 'projects');
        const q = query(projectRef, orderBy('projectName'));
        const snapshot = await getDocs(q);

        const projectDocs = snapshot.docs.map(doc => ({
          value: doc.id,
          label: doc.data().projectName
        }))
        setProjects(projectDocs)
        console.log(projectDocs)
      }catch(error){
        console.log(error)
      }finally{
        setIsLoading(false)
      }
    };
    fetchProjectsFromCollection()
  },[])

  const handleClearForm = () => {
    setFormData({
      phaseName: '',
      phaseStatus: '',
      phaseDueDate: '',
      phaseDescription: '',
      projectId: '',
      phasePriority: '',
      phaseAssignees: []
    })
    setResetKey(prev => prev + 1)
  }
  
  const handleAssigneesChange = (assignees) => {
    setFormData(prev => ({
      ...prev,
      phaseAssignees: assignees
    }))
  };

  const handleProjectChange = (project) => {
    setFormData(prev => ({
      ...prev,
      projectId: project?.value || project || ''
    }))
  }

  const handleStatusChange = (status) => {
    setFormData(prev => ({
      ...prev,
      phaseStatus: status?.value || status || ''
    }))
  }

  const handlePriorityChange = (priority) => {
    setFormData(prev => ({
      ...prev,
      phasePriority: priority?.value || priority || ''
    }))
  }

  const handleFormData = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev, 
      [name]: value
    }))
  }
  
  const handleFormSubmit = async (e) => {
    e.preventDefault()
    setIsLoading(true)

    if (creationMode === 'template') {
      if (!formData.projectId) {
        setError(true)
        setErrorMsg('Select a project to apply the phase template.')
        setTimeout(() => setError(false), 1200)
        setIsLoading(false)
        return
      }
      try {
        const res = await applyPhaseTemplateToProject({
          projectId: formData.projectId,
          templateId,
          assignees: formData.phaseAssignees,
          currentUser,
        })
        setIsSuccess(true)
        setErrorMsg(`Applied ${res.phaseCount} phases from template.`)
        setTimeout(() => setIsSuccess(false), 2500)
        handleClearForm()
      } catch (err) {
        setError(true)
        setErrorMsg(err?.message || 'Failed to apply template')
        setTimeout(() => setError(false), 1500)
      } finally {
        setIsLoading(false)
      }
      return
    }

    console.log(formData);
    // form validations
    if(formData.phaseAssignees.length === 0){
      setError(true)
      setErrorMsg('Kindly assign this phase implementation to a team member.')
      setTimeout(()=>{
        setError(false)
      }, 1200)
      return;
    }
    // form validations
    if(!formData.projectId){
      setError(true)
      setErrorMsg('Kindly select the project for the phase creation.')
      setTimeout(()=>{
        setError(false)
      }, 1200)
      return;
    }
    // form validations
    if(!formData.phaseDescription){
      setError(true)
      setErrorMsg('Kindly describe in few words what this phase is all about.')
      setTimeout(()=>{
        setError(false)
      }, 1200)
      return;
    }
    // form validations
    if(!formData.phaseDueDate){
      setError(true)
      setErrorMsg('Kindly select a due date for tracking purpose.')
      setTimeout(()=>{
        setError(false)
      }, 1200)
      return;
    }
    // form validations
    if(!formData.phaseName){
      setError(true)
      setErrorMsg('Kindly give a descriptive name to the current phase creation.')
      setTimeout(()=>{
        setError(false)
      }, 1200)
      return;
    }
    try{
      const phasePayload = {
        phaseName: formData.phaseName,
        phaseDescription: formData.phaseDescription,
        projectId: formData.projectId,
        phaseAssignees: formData.phaseAssignees,
        phaseDueDate: formData.phaseDueDate,
        phaseStatus: formData.phaseStatus || 'Open',
        phasePriority: formData.phasePriority || 'Medium'
      }
      const phaseRef = collection(db, 'projectPhases')
      const phaseDocRef = doc(phaseRef);
      const batch = writeBatch(db);

      batch.set(phaseDocRef, {
        ...phasePayload,
        stats: { taskCount: 0, openTasks: 0, completedTasks: 0 },
        addedBy: currentUser.email,
        createdAt: serverTimestamp()
      });

      const projectDocRef = doc(db, 'projects', formData.projectId);
      const projectSnapshot = await getDoc(projectDocRef);
      if(projectSnapshot.exists()){
        batch.update(projectDocRef, {
          projectPhases: arrayUnion({
            phaseId: phaseDocRef.id,
            phaseName: formData.phaseName,
            phaseStatus: formData.phaseStatus,
            phaseDueDate: formData.phaseDueDate,
            addedAt: new Date().toISOString()
          }),
          'stats.phaseCount': increment(1),
          'stats.openPhases': increment(1),
        });
      }else{
        console.warn(`Project with the project id: ${formData.projectId} not found!`)
        setError(true);
        setErrorMsg("Selected project not found. Phase was created but project update failed.");
        setTimeout(() => {setError(false)}, 1500);
      }
      await batch.commit();
      handleClearForm()
      setIsSuccess(true);
      setTimeout(() => {
        setIsSuccess(false);
      }, 2000)
    }catch(error){
      console.error(error)
      setError(true);
      setErrorMsg(error?.message || "An error occurred while creating the phase.");
      setTimeout(() => {
        setError(false);
      }, 1500)
    }finally{
      setIsLoading(false);
    }
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
        <div>
          <h1 className="page-title">New phase</h1>
          <p className="page-subtitle">Add a single phase or apply a delivery template to a project.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {isSuccess && <div className="alert-success">Phase saved successfully.</div>}
          {error && <div className="alert-error">{errorMsg}</div>}
        </div>
      </div>
      <div className="card overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 bg-gradient-to-r from-slate-50/80 to-white flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900">Phase details</h2>
        </div>
        <div className="p-5 sm:p-6">
          <form onSubmit={handleFormSubmit}>
            <div className="mb-5 flex gap-2">
              <button
                type="button"
                className={`px-3.5 py-1.5 text-sm font-semibold rounded-xl border transition-colors ${creationMode === 'single' ? 'bg-amber-50 border-amber-200 text-amber-900' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}
                onClick={() => setCreationMode('single')}
              >
                Single phase
              </button>
              <button
                type="button"
                className={`px-3.5 py-1.5 text-sm font-semibold rounded-xl border transition-colors ${creationMode === 'template' ? 'bg-amber-50 border-amber-200 text-amber-900' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}
                onClick={() => setCreationMode('template')}
              >
                From template
              </button>
            </div>
            <div className="grid grid-cols-1 gap-4">
              {creationMode === 'template' && (
                <>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2 md:gap-6">
                    <div className="flex flex-col gap-1">
                      <label className="form-label">Project</label>
                      <SelectInputWithOneValue
                        key={`tpl-project-${resetKey}`}
                        items={projects}
                        placeholder="Select project..."
                        onChange={handleProjectChange}
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="form-label">Phase template</label>
                      <select
                        className="px-4 py-2 border border-gray-300 w-full rounded-md"
                        value={templateId}
                        onChange={(e) => setTemplateId(e.target.value)}
                      >
                        {PHASE_TEMPLATES.map((t) => (
                          <option key={t.id} value={t.id}>{t.name} ({t.phases.length} phases)</option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="form-label">Default assignees (optional)</label>
                    <SelectMultiValuesInputTag
                      key={`tpl-assignees-${resetKey}`}
                      items={memberOptions}
                      placeholder={usersLoading ? 'Loading users…' : 'Assign team members...'}
                      onChange={handleAssigneesChange}
                    />
                  </div>
                </>
              )}
              {creationMode === 'single' && (
              <>
              {/* Task Title and Project Id */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 md:gap-6">
                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="phaseName"
                    className="text-xs md:text-sm flex items-center gap-2"
                  >
                    Phase Name
                    <span className="text-xs text-gray-400">
                      (Required -- Maximum 60 characters; extra characters will be truncated)
                    </span>
                  </label>
                  <input
                    type="text"
                    name="phaseName"
                    value={formData.phaseName}
                    onChange={handleFormData}
                    maxLength={60}
                    id="phaseName"
                    className="px-4 py-2 border border-gray-300 w-full rounded-md shadow ring ring-gray-300 focus:outline-none text-gray-600"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="projectName"
                    className="text-xs md:text-sm flex items-center gap-2"
                  >
                    Select Project for New Phase
                    <span className="text-xs text-gray-400">
                      (Required -- accepts only one value)
                    </span>
                  </label>
                  <SelectInputWithOneValue 
                    key={`project-${resetKey}`}
                    items={projects}
                    placeholder="Search project..."
                    tagName='projectName'
                    onChange={handleProjectChange}
                  />
                </div>
              </div>

              {/* Task Status and Priority */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 md:gap-6">
                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="taskStatus"
                    className="text-xs md:text-sm flex items-center gap-2"
                  >
                    Phase Status
                    <span className="text-xs text-gray-400">
                      (Default to Open if empty)
                    </span>
                  </label>
                  <SelectInputWithOneValue
                    key={`status-${resetKey}`} 
                    items={statuses}
                    placeholder="Select status..."
                    tagName='taskStatus'
                    onChange={handleStatusChange}
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="taskPriority"
                    className="text-xs md:text-sm flex items-center gap-2"
                  >
                    Phase Priority
                    <span className="text-xs text-gray-400">
                      (Default to medium if empty)
                    </span>
                  </label>
                  <SelectInputWithOneValue
                    key={`priority-${resetKey}`} 
                    items={priorities}
                    placeholder="Assign priority..."
                    tagName='taskPriority'
                    onChange={handlePriorityChange}
                  />
                </div>
              </div>

              {/* Task Due Date and Assignee */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 md:gap-6">
                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="phaseDueDate"
                    className="text-xs md:text-sm flex items-center gap-2"
                  >
                    Phase Due Date
                    <span className="text-xs text-gray-400">
                      (Required -- Must be today or later)
                    </span>
                  </label>
                  <input
                    type="date"
                    name="phaseDueDate"
                    value={formData.phaseDueDate}
                    onChange={handleFormData}
                    id="phaseDueDate"
                    className="px-4 py-2 border border-gray-300 w-full rounded-md shadow ring ring-gray-300 focus:outline-none text-gray-600"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="taskAssignees"
                    className="text-xs md:text-sm flex items-center gap-2"
                  >
                    Select Assignee(s) for New Phase
                    <span className="text-xs text-gray-400">
                      (Required -- accepts multiple values)
                    </span>
                  </label>
                  <SelectMultiValuesInputTag
                    key={`team-${resetKey}`}
                    maxSelected={4}
                    items={memberOptions}
                    placeholder={usersLoading ? 'Loading team…' : 'Select assignee(s)...'}
                    onChange={handleAssigneesChange}
                  />
                </div>
              </div>

              {/* Task Description */}
              <div className="flex flex-col gap-2">
                <label htmlFor="phaseDescription" className="flex items-center gap-2">
                  Phase Description
                  <span className="text-xs text-gray-400">
                    (Required -- Maximum 1200 characters; extra characters will be truncated)
                  </span>
                </label>
                <textarea
                  name="phaseDescription"
                  id="phaseDescription"
                  value={formData.phaseDescription}
                  onChange={handleFormData}
                  maxLength={1200}
                  rows={5}
                  className="px-4 py-2 border border-gray-300 w-full rounded-md shadow ring ring-gray-300 focus:outline-none text-gray-600"
                ></textarea>
              </div>
              </>
              )}

            </div>
            <div className="flex items-center justify-end gap-2 mt-6 pt-4 border-t border-slate-100">
              <button
               type="button"
               className="btn-secondary"
               onClick={handleClearForm}
              >
                Clear
              </button>
              <button
               type="submit"
               className="btn-primary"
              >
                {isLoading ? 'Saving…' : creationMode === 'template' ? 'Apply template' : 'Create phase'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

export default CreateTask;
