import { Routes, Route, Navigate } from 'react-router-dom';
import MainLayout from './layout/MainLayout';
import Dashboard from './features/dashboard/Dashboard';
import MyWork from './features/dashboard/MyWork';
import Settings from './features/settings/pages/settings';
import Login from './features/auth/pages/Login';
import ProtectedRoutes from './features/auth/services/ProtectedRoutes';
import AccountDisabledRoute from './features/auth/services/AccountDisabledRoute';
import Unauthorized from './features/auth/components/Unauthorized';
import RoleProtectedRoutes from './features/auth/services/roleProtectedRoute';
import TaskList from './features/requests/pages/requestsList';
import ProjectsView from './features/requests/pages/ProjectsView';
import RequestStatusPage from './features/status/RequestStatusPage';
import { ROLES } from './constants/roles';

/**
 * v2 IA (README §14): Requests, My Work, Projects (classification filter),
 * Dashboard, Administration. Project hub / phases / WP Kanban removed.
 */
function App() {
  return (
    <Routes>
      <Route path="login" element={<Login />} />
      <Route path="unauthorized" element={<Unauthorized />} />
      <Route path="account-disabled" element={<AccountDisabledRoute />} />
      <Route path="status/:token" element={<RequestStatusPage />} />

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
        <Route path="tasks" element={<TaskList />} />
        <Route path="requests" element={<Navigate to="/tasks" replace />} />
        <Route path="requests-list" element={<Navigate to="/tasks" replace />} />
        <Route path="projects" element={<ProjectsView />} />

        {/* Discarded PM module — permanent redirects */}
        <Route path="projects/:projectId" element={<Navigate to="/projects" replace />} />
        <Route path="phases" element={<Navigate to="/tasks" replace />} />
        <Route path="project-tasks" element={<Navigate to="/tasks" replace />} />
        <Route path="new-project" element={<Navigate to="/tasks" replace />} />
        <Route path="new-phase" element={<Navigate to="/tasks" replace />} />
        <Route path="new-task" element={<Navigate to="/tasks" replace />} />
        <Route path="team-performance" element={<Navigate to="/dashboard" replace />} />
        <Route path="requests-sla" element={<Navigate to="/tasks" replace />} />
        <Route path="breached-sla" element={<Navigate to="/tasks" replace />} />

        <Route
          path="settings"
          element={
            <RoleProtectedRoutes allowedRoles={[ROLES.ADMIN, 'Admin', 'admin']}>
              <Settings />
            </RoleProtectedRoutes>
          }
        />
        <Route path="administration" element={<Navigate to="/settings" replace />} />
      </Route>
    </Routes>
  );
}

export default App;
