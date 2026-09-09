import { Routes, Route, Navigate } from 'react-router-dom'
import MainLayout from './layout/MainLayout';
import Dashboard from './features/dashboard/Dashboard';
import MyWork from './features/dashboard/MyWork';
import PhasesList from './features/tasks/pages/tasks';
import Settings from './features/settings/pages/settings';
import CreatePhase from './features/tasks/pages/createTask';
import NewProjects from './features/projects/pages/createProject';
import Projects from './features/projects/pages/projects';
import ProjectHub from './features/projects/pages/ProjectHub';
import ProjectTasks from './features/subTasks/pages/subTasks';
import CreateProjectTask from './features/subTasks/pages/createSubTask';
import Login from './features/auth/pages/Login';
import ProtectedRoutes from './features/auth/services/ProtectedRoutes';
import AccountDisabledRoute from './features/auth/services/AccountDisabledRoute';
import Unauthorized from './features/auth/components/Unauthorized';
import RoleProtectedRoutes from './features/auth/services/roleProtectedRoute';
import TaskList from './features/requests/pages/requestsList';
import RequestsSLA from './features/requests/pages/requestsSLA';
import SLABreached from './features/requests/pages/SlaBreached';
import RequestsDashboard from './features/requests/pages/dashboardRequests';
import { ROLES } from './constants/roles';

const MANAGER_ROLES = [ROLES.SUPER_ADMIN, ROLES.ADMIN, 'Admin', 'super-admin', 'admin'];
const LEAD_ROLES = [...MANAGER_ROLES, ROLES.TEAM_LEAD, 'team-lead', 'team_lead'];
const CREATE_ROLES = [...LEAD_ROLES, ROLES.CONTRIBUTOR, 'team-member', 'contributor'];

function App() {
  return (
    <Routes>
      <Route path="login" element={<Login />} />
      <Route path="unauthorized" element={<Unauthorized />} />
      <Route path="account-disabled" element={<AccountDisabledRoute />} />

      <Route
        path="/"
        element={
          <ProtectedRoutes>
            <MainLayout />
          </ProtectedRoutes>
        }
      >
        <Route index element={<Navigate to="/dashboard" replace />} />
        <Route path="dashboard" element={<Dashboard />} />
        <Route path="my-work" element={<MyWork />} />
        <Route path="projects" element={<Projects />} />
        <Route path="projects/:projectId" element={<ProjectHub />} />
        <Route path="phases" element={<PhasesList />} />
        <Route path="project-tasks" element={<ProjectTasks />} />
        {/* Intake tasks — Firestore `requests` during migration */}
        <Route path="tasks" element={<TaskList />} />
        <Route path="requests-list" element={<Navigate to="/tasks" replace />} />
        <Route
          path="team-performance"
          element={
            <RoleProtectedRoutes allowedRoles={[...MANAGER_ROLES, ROLES.TEAM_LEAD, 'team_lead', 'team-lead']}>
              <RequestsDashboard />
            </RoleProtectedRoutes>
          }
        />
        <Route path="requests-sla" element={<RequestsSLA />} />
        <Route path="breached-sla" element={<SLABreached />} />

        <Route
          path="new-project"
          element={
            <RoleProtectedRoutes allowedRoles={MANAGER_ROLES}>
              <NewProjects />
            </RoleProtectedRoutes>
          }
        />
        <Route
          path="new-phase"
          element={
            <RoleProtectedRoutes allowedRoles={LEAD_ROLES}>
              <CreatePhase />
            </RoleProtectedRoutes>
          }
        />
        <Route
          path="new-task"
          element={
            <RoleProtectedRoutes allowedRoles={CREATE_ROLES}>
              <CreateProjectTask />
            </RoleProtectedRoutes>
          }
        />
        <Route path="settings" element={<Settings />} />
      </Route>
    </Routes>
  );
}

export default App;
