/** RBAC — Automation Request Tracker v2: admin | member | viewer */

export const ROLES = {
  ADMIN: 'admin',
  MEMBER: 'member',
  VIEWER: 'viewer',
  // Legacy aliases kept only for migration reads — prefer ROLES.ADMIN/MEMBER/VIEWER
  SUPER_ADMIN: 'admin',
  TEAM_LEAD: 'member',
  CONTRIBUTOR: 'member',
};

/** Map every known legacy role → canonical v2 role */
export const LEGACY_ROLE_MAP = {
  admin: ROLES.ADMIN,
  Admin: ROLES.ADMIN,
  administrator: ROLES.ADMIN,
  super_admin: ROLES.ADMIN,
  'super-admin': ROLES.ADMIN,
  member: ROLES.MEMBER,
  Member: ROLES.MEMBER,
  team_lead: ROLES.MEMBER,
  'team-lead': ROLES.MEMBER,
  contributor: ROLES.MEMBER,
  'team-member': ROLES.MEMBER,
  viewer: ROLES.VIEWER,
  Viewer: ROLES.VIEWER,
  guest: ROLES.VIEWER,
};

export function normalizeRole(role) {
  if (!role) return ROLES.VIEWER;
  return LEGACY_ROLE_MAP[role] || LEGACY_ROLE_MAP[String(role).toLowerCase()] || ROLES.VIEWER;
}

export const ROLE_LABELS = {
  [ROLES.ADMIN]: 'Administrator',
  [ROLES.MEMBER]: 'Member',
  [ROLES.VIEWER]: 'Viewer',
};

export const ROLE_OPTIONS = [
  { value: ROLES.ADMIN, label: ROLE_LABELS[ROLES.ADMIN] },
  { value: ROLES.MEMBER, label: ROLE_LABELS[ROLES.MEMBER] },
  { value: ROLES.VIEWER, label: ROLE_LABELS[ROLES.VIEWER] },
];

export const ROLE_HIERARCHY = {
  [ROLES.ADMIN]: 3,
  [ROLES.MEMBER]: 2,
  [ROLES.VIEWER]: 1,
};

export function hasMinRole(role, minRole) {
  return (ROLE_HIERARCHY[normalizeRole(role)] || 0) >= (ROLE_HIERARCHY[normalizeRole(minRole)] || 0);
}

export function isAdmin(role) {
  return normalizeRole(role) === ROLES.ADMIN;
}

export function isMember(role) {
  return hasMinRole(role, ROLES.MEMBER);
}

export function canCreateTask(role) {
  return isMember(role);
}

/** v2: no convert-to-project PM module */
export function canConvertToProject() {
  return false;
}

export function canAssignTasks(role) {
  return isMember(role);
}

export function canManageUsers(role) {
  return isAdmin(role);
}

export function canChangeRoles(role) {
  return isAdmin(role);
}

export function canViewReports(role) {
  return isMember(role);
}

export function canConfigureSystem(role) {
  return isAdmin(role);
}

export function canMutateRequests(role) {
  return isMember(role);
}
