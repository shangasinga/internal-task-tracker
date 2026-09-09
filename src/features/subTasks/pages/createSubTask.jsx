import React, { useState, useEffect, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom';
import { doc, arrayUnion, collection, getDoc, getDocs, increment, orderBy, query, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db } from '../../../../firebaseConfig';
import { useAuth } from '../../../hooks/AuthContext';
import SelectInputWithOneValue from '../../../utils/SelectInputWithOneValue';
import SelectMultiValuesInputTag from '../../../utils/SelectMultiValuesInputTag';
import { useActiveUsers, usersToSelectOptions } from '../../../hooks/useActiveUsers';

function CreateSubTask() {
  const [searchParams] = useSearchParams();
  const preselectedProjectId = searchParams.get('projectId') || '';
  const [ error, setError ] = useState(false)
  const [ isSuccess,  setIsSuccess ] = useState(false);
  const [ errorMsg, setErrorMsg ] = useState();
  const [ isLoading, setIsLoading ] = useState(false)
  const [ projects, setProjects ] = useState([]);
  const [ resetKey, setResetKey ] = useState(0)
  const [ allPhases, setAllPhases ] = useState([])
  const { currentUser } = useAuth()
  const { data: activeUsers = [], isLoading: usersLoading } = useActiveUsers();
  const memberOptions = usersToSelectOptions(activeUsers);

    const [ formData, setFormData ] = useState({
        taskName: '',
        taskPriority: '',
        taskStatus: '',
        taskDescription: '',
        taskDueDate: '',
        projectId: preselectedProjectId,
        phaseId: '',
        taskAssignees: [],
      })
    
      const statuses = [
        { value: 'Open',  label: 'Open Task' },
        { value: 'Completed',  label: 'Completed Task' }, 
        { value: 'In-Progress',  label: 'Task In Progress' },
        { value: 'In-Review',  label: 'Task In Review' },
        { value: 'Archived',  label: 'Archived Task' },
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

      useEffect(() => {
        const fetchPhasesFromCollection = async () => {
          try{
            const phaseRef = collection(db, 'projectPhases');
            const q = query(phaseRef, orderBy('phaseName'));
            const snapshot = await getDocs(q);
            setAllPhases(snapshot.docs.map((d) => ({
              id: d.id,
              projectId: d.data().projectId,
              phaseName: d.data().phaseName,
            })))
          }catch(err){
            console.error(err)
          }
        };
        fetchPhasesFromCollection()
      },[])

      const phases = useMemo(() => {
        if (!formData.projectId) return [];
        return allPhases
          .filter((p) => p.projectId === formData.projectId)
          .map((p) => ({ value: p.id, label: p.phaseName }));
      }, [allPhases, formData.projectId]);

      const handlePhaseChange = (selectedPhase) => {
        setFormData(prev => ({
          ...prev,
          phaseId: selectedPhase?.value || selectedPhase || ''
        }))
      }
    
      const handleProjectChange  = (project) => {
        setFormData(prev => ({
          ...prev,
          projectId: project?.value || project || '',
          phaseId: '',
        }))
        setResetKey(prev => prev + 1)
      }

      const handleAssigneesChange = (assignees) => {
        setFormData(prev => ({
          ...prev,
          taskAssignees: assignees,
        }))
      }
    
      const handlePriorityChange = (selectedPriority) => {
        setFormData(prev => ({
          ...prev,
          taskPriority: selectedPriority?.value || selectedPriority || ''
        }))
      }
    
      const handleStatusChange = (selectedStatus) => {
        setFormData(prev => ({
          ...prev,
          taskStatus: selectedStatus?.value || selectedStatus || ''
        }))
      }
    
      const handleInputChange = (e) => {
        const { name, value } = e.target;
        setFormData(prev => ({
          ...prev,
          [name]: value
        }))
      }

      const handleFormClear = () => {
        setFormData({
          taskName: '',
          taskPriority: '',
          taskStatus: '',
          taskDescription: '',
          taskDueDate: '',
          projectId: '',
          phaseId: '',
          taskAssignees: [],
        })
        setResetKey(prev => prev + 1)
      }
    
      const handleFormSubmit = async (e) => {
        e.preventDefault();
        setIsLoading(true);
        console.log(formData)
        // Form validation section
        const formFields = [
          {value:'taskName', label: 'Task Name'},
          {value:'taskPriority', label: 'Task Priority'},
          {value:'taskStatus', label: 'Task Status'},
          {value:'taskDescription', label: 'Task Description'},
          {value:'projectId', label: 'Project for the new Task'},
          {value:'phaseId', label: 'Phase for the new Task'},
          {value:'taskAssignees', label: 'Task Assignee(s)', isArray: true},
        ]

        for(const field of formFields) {
          const val = formData[field.value];
          const empty = field.isArray ? !val?.length : !val;
          if(empty){
            setError(true);
            setErrorMsg(`${field.label} is required!`);
            setTimeout(() => setError(false), 1200);
            setIsLoading(false)
            return;
          }
        }

        // saving filled data into task
        try{
          const taskPayload = {
            taskName: formData.taskName,
            taskDescription: formData.taskDescription,
            taskPriority: formData.taskPriority || 'Medium',
            taskStatus: formData.taskStatus || 'Open',
            taskAssignees: formData.taskAssignees,
            projectId: formData.projectId,
            phaseId: formData.phaseId,
            taskDueDate: formData.taskDueDate || null,
          }
          const taskRef = collection(db, 'phaseTasks');
          const taskDocRef = doc(taskRef);
          const batch = writeBatch(db);

          batch.set(taskDocRef, {
            ...taskPayload,
            addedBy: currentUser?.email,
            createdAt: serverTimestamp()
          });

          const phaseDocRef = doc(db, 'projectPhases', formData.phaseId);
          const phaseDocSnapshot = await getDoc(phaseDocRef);

          if(phaseDocSnapshot.exists()){
            batch.update(phaseDocRef, {
              phaseTasks: arrayUnion({
                taskId: taskDocRef.id,
                taskName: formData.taskName,
                taskStatus: formData.taskStatus,
                addedAt: new Date().toISOString()
              }),
              'stats.taskCount': increment(1),
              'stats.openTasks': increment(1),
            });

            const projectDocRef = doc(db, 'projects', formData.projectId);
            batch.update(projectDocRef, {
              'stats.taskCount': increment(1),
            });
          }
          await batch.commit();
          setIsSuccess(true);
          setTimeout(()=>{
            setIsSuccess(false);
          }, 2000);
          handleFormClear()
        }catch(err){
          console.log(err)
          setError(true)
          setError(err.message || 'Error creating task');
          setTimeout(() => setError(false), 1200);
        }finally{
          setIsLoading(false)
        }
      }
    
  return (
    <div className="space-y-6 max-w-4xl">
    <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
      <div>
        <h1 className="page-title">New project task</h1>
        <p className="page-subtitle">Create work items under a project phase with assignees and due dates.</p>
      </div>
      <div className="flex flex-wrap gap-2">
          {isSuccess && <div className="alert-success">Task created successfully.</div>}
          {error && <div className="alert-error">{errorMsg}</div>}
      </div>
    </div>
    <div className="card overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-100 bg-gradient-to-r from-slate-50/80 to-white">
        <h2 className="text-sm font-bold text-slate-900">Task details</h2>
      </div>
      <div className="p-5 sm:p-6">
        <form onSubmit={handleFormSubmit}>
          <div className="grid grid-cols-1 gap-4">
            {/* Task Name and priority */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 md:gap-6">
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="taskName"
                  className="text-xs md:text-sm flex items-center gap-2"
                >
                  Task Name
                  <span className="text-xs text-gray-400">
                    (Required -- Maximum 60 characters; extra characters will be truncated)
                  </span>
                </label>
                <input
                  type="text"
                  name="taskName"
                  id="taskName"
                  value={formData.taskName}
                  onChange={handleInputChange}
                  maxLength={60}
                  className="px-4 py-2 border border-gray-300 w-full rounded-md shadow ring ring-gray-300 focus:outline-none text-gray-600"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="taskPriority"
                  className="text-xs md:text-sm flex items-center gap-2"
                >
                  Task Priority
                  <span className="text-xs text-gray-400">
                    (Defaults to Medium if left empty)
                  </span>
                </label>
                <SelectInputWithOneValue 
                  key={`priority-${resetKey}`}
                  items={priorities}
                  placeholder="Select priority..."
                  onChange={handlePriorityChange}
                />
              </div>
            </div>

            {/* Task due date */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 md:gap-6">
              <div className="flex flex-col gap-1">
                <label htmlFor="taskDueDate" className="form-label">
                  Task due date
                  <span className="text-slate-400 font-normal ml-1">(optional)</span>
                </label>
                <input
                  type="date"
                  name="taskDueDate"
                  id="taskDueDate"
                  value={formData.taskDueDate}
                  onChange={handleInputChange}
                  className="px-4 py-2 border border-gray-300 w-full rounded-md shadow ring ring-gray-300 focus:outline-none text-gray-600"
                />
              </div>
            </div>

            {/* Project then Phase — phase list filtered by project */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 md:gap-6">
              <div className="flex flex-col gap-1">
                <label htmlFor="projectTag" className="form-label">
                  Select Project for New Task
                  <span className="text-slate-400 font-normal ml-1">(required)</span>
                </label>
                <SelectInputWithOneValue
                  key={`project-${resetKey}`} 
                  items={projects}
                  placeholder="Select project..."
                  onChange={handleProjectChange}
                />
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor="phaseTag" className="form-label">
                  Select Phase for New Task
                  <span className="text-slate-400 font-normal ml-1">(required)</span>
                </label>
                <SelectInputWithOneValue 
                  key={`phase-${resetKey}-${formData.projectId}`}
                  items={phases}
                  placeholder={formData.projectId ? (phases.length ? 'Select phase...' : 'No phases for this project') : 'Select a project first'}
                  onChange={handlePhaseChange}
                />
              </div>
            </div>

            {/* Assignees */}
            <div className="flex flex-col gap-1">
              <label className="form-label">
                Task Assignee(s)
                <span className="text-slate-400 font-normal ml-1">(required)</span>
              </label>
              <SelectMultiValuesInputTag
                key={`assignees-${resetKey}`}
                maxSelected={4}
                items={memberOptions}
                placeholder={usersLoading ? 'Loading team…' : 'Select assignee(s)...'}
                onChange={handleAssigneesChange}
              />
            </div>

            {/* Task Status */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 md:gap-6">
              <div className="flex flex-col gap-1">
                <label htmlFor="taskStatus" className="form-label">
                  Task Status
                </label>
                <SelectInputWithOneValue
                  key={`status-${resetKey}`}
                  items={statuses}
                  placeholder="Select status..."
                  onChange={handleStatusChange}
                />
              </div>
            </div>

            {/* Task Description */}
            <div className="flex flex-col gap-2">
              <label htmlFor="taskDescription" className="flex items-center gap-2 text-xs">
                Task Description
                <span className="text-xs text-gray-400">
                  (Required -- Maximum 1200 characters; extra characters will be truncated)
                </span>
              </label>
              <textarea
                name="taskDescription"
                id="taskDescription"
                value={formData.taskDescription}
                onChange={handleInputChange}
                maxLength={1200}
                rows={5}
                className="px-4 py-2 border border-gray-300 w-full rounded-md shadow ring ring-gray-300 focus:outline-none text-gray-600"
              ></textarea>
            </div>

          </div>
          <div className="flex items-center justify-end gap-2 mt-6 pt-4 border-t border-slate-100">
            <button 
              type='button'
              className="btn-secondary"
              onClick={handleFormClear}
            >
              Clear
            </button>
            <button
              type='submit' 
              className="btn-primary"
            >
              {isLoading ? 'Saving…': 'Create task'}
            </button>
          </div>
        </form>
      </div>
    </div>
  </div>
  )
}

export default CreateSubTask