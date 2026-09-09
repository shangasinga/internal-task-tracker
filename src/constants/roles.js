/** RBAC — README uses snake_case roles */

export const ROLES = {
  SUPER_ADMIN: 'super_admin',
  ADMIN: 'admin',
  TEAM_LEAD: 'team_lead',
  CONTRIBUTOR: 'contributor',
  VIEWER: 'viewer',
};

/** Map every known legacy / hyphenated role → canonical */
export const LEGACY_ROLE_MAP = {
  super_admin: ROLES.SUPER_ADMIN,
  'super-admin': ROLES.SUPER_ADMIN,
  admin: ROLES.ADMIN,
  Admin: ROLES.ADMIN,
  team_lead: ROLES.TEAM_LEAD,
  'team-lead': ROLES.TEAM_LEAD,
  contributor: ROLES.CONTRIBUTOR,
  'team-member': ROLES.CONTRIBUTOR,
  viewer: ROLES.VIEWER,
  guest: ROLES.VIEWER,
};

export function normalizeRole(role) {
  if (!role) return ROLES.VIEWER;
  return LEGACY_ROLE_MAP[role] || LEGACY_ROLE_MAP[String(role).toLowerCase()] || ROLES.VIEWER;
}

export const ROLE_LABELS = {
  [ROLES.SUPER_ADMIN]: 'Super admin',
  [ROLES.ADMIN]: 'Admin',
  [ROLES.TEAM_LEAD]: 'Team lead',
  [ROLES.CONTRIBUTOR]: 'Contributor',
  [ROLES.VIEWER]: 'Viewer',
};

export const ROLE_OPTIONS = Object.entries(ROLE_LABELS).map(([value, label]) => ({
  value,
  label,
}));

export const ROLE_HIERARCHY = {
  [ROLES.SUPER_ADMIN]: 5,
  [ROLES.ADMIN]: 4,
  [ROLES.TEAM_LEAD]: 3,
  [ROLES.CONTRIBUTOR]: 2,
  [ROLES.VIEWER]: 1,
};

export function hasMinRole(role, minRole) {
  return (ROLE_HIERARCHY[normalizeRole(role)] || 0) >= (ROLE_HIERARCHY[minRole] || 0);
}

export function canCreateTask(role) {
  return hasMinRole(role, ROLES.CONTRIBUTOR);
}

export function canConvertToProject(role) {
  return hasMinRole(role, ROLES.ADMIN);
}

export function canAssignTasks(role) {
  return hasMinRole(role, ROLES.TEAM_LEAD);
}

export function canManageUsers(role) {
  return hasMinRole(role, ROLES.ADMIN);
}

export function canChangeRoles(role) {
  return normalizeRole(role) === ROLES.SUPER_ADMIN;
}

export function canViewReports(role) {
  return hasMinRole(role, ROLES.ADMIN);
}

export function canConfigureSystem(role) {
  return hasMinRole(role, ROLES.ADMIN);
}
