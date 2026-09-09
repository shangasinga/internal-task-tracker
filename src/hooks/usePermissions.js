import { useAuth } from './AuthContext';
import { normalizeRole, canCreateTask, canConvertToProject, canAssignTasks, canManageUsers, canChangeRoles, canViewReports, canConfigureSystem, ROLE_LABELS } from '../constants/roles';

export function usePermissions() {
  const { currentUser, userProfile, loading: authLoading } = useAuth();
  const role = normalizeRole(userProfile?.role);
  const roleDataLoading = authLoading;

  return {
    role,
    roleLabel: ROLE_LABELS[role],
    loading: roleDataLoading,
    isActive: userProfile?.isActive !== false,
    canCreateTask: canCreateTask(role),
    canConvertToProject: canConvertToProject(role),
    canAssignTasks: canAssignTasks(role),
    canManageUsers: canManageUsers(role),
    canChangeRoles: canChangeRoles(role),
    canViewReports: canViewReports(role),
    canConfigureSystem: canConfigureSystem(role),
  };
}
