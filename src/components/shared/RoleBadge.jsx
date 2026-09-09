import { normalizeRole, ROLE_LABELS, ROLES } from '../../constants/roles';

const ROLE_STYLES = {
  [ROLES.SUPER_ADMIN]: 'bg-slate-900 text-amber-300 ring-slate-700',
  [ROLES.ADMIN]: 'bg-amber-50 text-amber-900 ring-amber-200',
  [ROLES.TEAM_LEAD]: 'bg-sky-50 text-sky-800 ring-sky-200',
  [ROLES.CONTRIBUTOR]: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
  [ROLES.VIEWER]: 'bg-slate-100 text-slate-600 ring-slate-200',
};

export default function RoleBadge({ role }) {
  const key = normalizeRole(role);
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-lg text-xs font-semibold ring-1 ring-inset ${
        ROLE_STYLES[key] || ROLE_STYLES[ROLES.VIEWER]
      }`}
    >
      {ROLE_LABELS[key] || role || 'Viewer'}
    </span>
  );
}
