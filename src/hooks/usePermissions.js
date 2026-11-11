import { useAuth } from './AuthContext';
import {
  normalizeRole,
  canCreateTask,
  canConvertToProject,
  canAssignTasks,
  canManageUsers,
  canChangeRoles,
  canViewReports,
  canConfigureSystem,
  canMutateRequests,
  ROLE_LABELS,
  ROLES,
  isAdmin,
  isMember,
} from '../constants/roles';

export function usePermissions() {
  const { userProfile, loading: authLoading } = useAuth();
  const role = normalizeRole(userProfile?.role);
  const status = userProfile?.status;
  const isActive =
    userProfile?.isActive !== false &&
    status !== 'disabled' &&
    status !== 'invited';

  return {
    role,
    roleLabel: ROLE_LABELS[role] || role,
    loading: authLoading,
    isActive,
    isAdmin: isAdmin(role),
    isMember: isMember(role),
    isViewer: role === ROLES.VIEWER,
    canCreateTask: canCreateTask(role),
    canConvertToProject: canConvertToProject(role),
    canAssignTasks: canAssignTasks(role),
    canManageUsers: canManageUsers(role),
    canChangeRoles: canChangeRoles(role),
    canViewReports: canViewReports(role),
    canConfigureSystem: canConfigureSystem(role),
    canMutateRequests: canMutateRequests(role),
  };
}
