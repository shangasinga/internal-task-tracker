import { useCallback, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  UserPlusIcon,
  MagnifyingGlassIcon,
  ShieldCheckIcon,
  ClockIcon,
  UserGroupIcon,
  NoSymbolIcon,
} from '@heroicons/react/24/outline';
import { useAuth } from '../../../hooks/AuthContext';
import { usePermissions } from '../../../hooks/usePermissions';
import { TEAM_USERS_KEY, useTeamUsers } from '../../../hooks/useTeamUsers';
import { useCursorPages } from '../../../hooks/useCursorPages';
import { useLocalPages } from '../../../hooks/useLocalPages';
import TablePagination from '../../../components/shared/TablePagination';
import {
  countUserAuditLogs,
  fetchPendingInvites,
  fetchUserAuditLogPage,
  inviteUser,
  revokeInvite,
  updateUserRole,
  setUserActiveStatus,
  getUserStats,
} from '../../../lib/userService';
import { ROLE_OPTIONS, ROLES, normalizeRole } from '../../../constants/roles';
import MetricCard from '../../../components/shared/MetricCard';
import SegmentedTabs from '../../../components/shared/SegmentedTabs';
import RoleBadge from '../../../components/shared/RoleBadge';
import StatusBadge from '../../../components/shared/StatusBadge';
import ModalShell from '../../../components/shared/ModalShell';
import ModalFooter from '../../../components/shared/ModalFooter';
import ModalAlert from '../../../components/shared/ModalAlert';
import ModalFormSection from '../../../components/shared/ModalFormSection';
import EmptyState from '../../../components/EmptyState';
import SkeletonTable from '../../../components/SkeletonTable';
import { formatTimestamp } from '../../../utils/statusHelpers';

const PERMISSION_MATRIX = [
  { feature: 'View requests & dashboards', roles: [ROLES.VIEWER, ROLES.MEMBER, ROLES.ADMIN] },
  { feature: 'Edit requests & documentation', roles: [ROLES.MEMBER, ROLES.ADMIN] },
  { feature: 'Assign, reassign & follow-ups', roles: [ROLES.MEMBER, ROLES.ADMIN] },
  { feature: 'Manage users & invites', roles: [ROLES.ADMIN] },
  { feature: 'Routing rules & integrations', roles: [ROLES.ADMIN] },
  { feature: 'Migration & outbox retry', roles: [ROLES.ADMIN] },
];

const INVITES_KEY = ['pendingInvites'];
const AUDIT_PAGE_KEY = ['auditPage'];
const AUDIT_COUNT_KEY = ['auditCount'];

const TABS = [
  { id: 'members', label: 'Members' },
  { id: 'invites', label: 'Pending invites' },
  { id: 'permissions', label: 'Permissions' },
  { id: 'audit', label: 'Audit log' },
];

export default function UserManagement() {
  const { currentUser } = useAuth();
  const { canManageUsers, canChangeRoles, loading: permLoading } = usePermissions();

  const queryClient = useQueryClient();
  const [tab, setTab] = useState('members');
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  const [inviteOpen, setInviteOpen] = useState(false);
  const [editUser, setEditUser] = useState(null);
  const [deactivateTarget, setDeactivateTarget] = useState(null);
  const [deactivateReason, setDeactivateReason] = useState('');

  const [inviteForm, setInviteForm] = useState({ email: '', displayName: '', role: ROLES.MEMBER, department: '' });
  const [editRole, setEditRole] = useState(ROLES.VIEWER);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [saving, setSaving] = useState(false);

  const usersQuery = useTeamUsers({ enabled: canManageUsers });
  const invitesQuery = useQuery({
    queryKey: INVITES_KEY,
    queryFn: fetchPendingInvites,
    enabled: canManageUsers,
    staleTime: 10 * 60 * 1000,
  });
  const audit = useCursorPages({
    pageKey: AUDIT_PAGE_KEY,
    countKey: AUDIT_COUNT_KEY,
    fetchPage: fetchUserAuditLogPage,
    fetchCount: countUserAuditLogs,
    enabled: canManageUsers && tab === 'audit',
  });

  const users = useMemo(() => usersQuery.data || [], [usersQuery.data]);
  const invites = useMemo(() => invitesQuery.data || [], [invitesQuery.data]);
  const loading = usersQuery.isLoading || invitesQuery.isLoading;
  const loadError = [
    usersQuery.error && 'members',
    invitesQuery.error && 'pending invites',
    audit.error && 'audit log',
  ].filter(Boolean);

  const load = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: TEAM_USERS_KEY });
    queryClient.invalidateQueries({ queryKey: INVITES_KEY });
    queryClient.invalidateQueries({ queryKey: AUDIT_PAGE_KEY });
    queryClient.invalidateQueries({ queryKey: AUDIT_COUNT_KEY });
  }, [queryClient]);

  const stats = useMemo(() => getUserStats(users, invites), [users, invites]);

  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      const q = search.toLowerCase();
      const matchesSearch =
        !q ||
        (u.email || '').toLowerCase().includes(q) ||
        (u.displayName || '').toLowerCase().includes(q);
      const matchesRole = roleFilter === 'all' || normalizeRole(u.role) === roleFilter;
      const matchesStatus =
        statusFilter === 'all' ||
        (statusFilter === 'active' && u.isActive !== false) ||
        (statusFilter === 'deactivated' && u.isActive === false);
      return matchesSearch && matchesRole && matchesStatus;
    });
  }, [users, search, roleFilter, statusFilter]);
  const memberPages = useLocalPages(filteredUsers, `${search}|${roleFilter}|${statusFilter}`);
  const invitePages = useLocalPages(invites);

  const handleInvite = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await inviteUser({
        ...inviteForm,
        invitedBy: currentUser?.email,
      });
      setSuccess('Invite sent. User can sign in after accepting.');
      setInviteOpen(false);
      setInviteForm({ email: '', displayName: '', role: ROLES.MEMBER, department: '' });
      load();
    } catch (err) {
      setError(err.message || 'Failed to send invite.');
    } finally {
      setSaving(false);
    }
  };

  const handleRoleSave = async (e) => {
    e.preventDefault();
    if (!editUser) return;
    setSaving(true);
    setError('');
    try {
      await updateUserRole({
        userId: editUser.id,
        role: editRole,
        performedBy: currentUser?.email,
      });
      setSuccess('Role updated.');
      setEditUser(null);
      load();
    } catch (err) {
      setError(err.message || 'Failed to update role.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeactivate = async () => {
    if (!deactivateTarget) return;
    setSaving(true);
    try {
      await setUserActiveStatus({
        userId: deactivateTarget.id,
        isActive: false,
        performedBy: currentUser?.email,
        reason: deactivateReason,
      });
      setDeactivateTarget(null);
      setDeactivateReason('');
      load();
    } catch (err) {
      setError(err.message || 'Failed to deactivate user.');
    } finally {
      setSaving(false);
    }
  };

  const handleReactivate = async (user) => {
    try {
      await setUserActiveStatus({
        userId: user.id,
        isActive: true,
        performedBy: currentUser?.email,
      });
      setSuccess(`${user.email} reactivated.`);
      load();
    } catch (err) {
      setError(err.message || 'Failed to reactivate user.');
    }
  };

  const handleRevokeInvite = async (email) => {
    try {
      await revokeInvite(email, currentUser?.email);
      setSuccess('Invite revoked.');
      load();
    } catch (err) {
      setError(err.message || 'Failed to revoke invite.');
    }
  };

  if (!canManageUsers && !permLoading) {
    return (
      <p className="text-sm text-amber-800 bg-amber-50 border border-amber-100 rounded-xl px-4 py-3">
        You need Admin access to manage users and permissions.
      </p>
    );
  }

  return (
    <div className="space-y-6">
      <ModalAlert type="error" message={error || (loadError.length ? `Could not load ${loadError.join(', ')}. Refresh to try again.` : '')} />
      <ModalAlert type="success" message={success} />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <MetricCard label="Active members" value={stats.active} icon={UserGroupIcon} accent="green" loading={loading} />
        <MetricCard label="Pending invites" value={stats.pending} icon={ClockIcon} accent="blue" loading={loading} />
        <MetricCard label="Deactivated" value={stats.deactivated} icon={NoSymbolIcon} accent="red" loading={loading} />
        <MetricCard label="Admins" value={stats.admins} icon={ShieldCheckIcon} accent="sun" loading={loading} />
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <SegmentedTabs tabs={TABS} active={tab} onChange={setTab} />
        {tab === 'members' && (
          <button type="button" className="btn-primary gap-2 shrink-0" onClick={() => setInviteOpen(true)}>
            <UserPlusIcon className="h-4 w-4" />
            Invite user
          </button>
        )}
        {tab === 'invites' && (
          <button type="button" className="btn-primary gap-2 shrink-0" onClick={() => setInviteOpen(true)}>
            <UserPlusIcon className="h-4 w-4" />
            New invite
          </button>
        )}
      </div>

      {tab === 'members' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <MagnifyingGlassIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name or email…"
                className="form-input pl-10"
              />
            </div>
            <select className="form-input sm:max-w-[160px]" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
              <option value="all">All roles</option>
              {ROLE_OPTIONS.map((r) => (
                <option key={r.value} value={r.value}>{r.label}</option>
              ))}
            </select>
            <select className="form-input sm:max-w-[160px]" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="all">All status</option>
              <option value="active">Active</option>
              <option value="deactivated">Deactivated</option>
            </select>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200/80">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Member</th>
                  <th>Role</th>
                  <th>Department</th>
                  <th>Last login</th>
                  <th>Status</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={6}><SkeletonTable rows={4} cols={6} /></td></tr>
                ) : filteredUsers.length === 0 ? (
                  <tr><td colSpan={6}><EmptyState title="No users match" description="Try adjusting filters or invite someone new." /></td></tr>
                ) : (
                  memberPages.rows.map((user) => (
                    <tr key={user.id} className={user.isActive === false ? 'opacity-60' : ''}>
                      <td>
                        <div className="flex items-center gap-3">
                          <img
                            src={user.photoURL || `https://ui-avatars.com/api/?name=${encodeURIComponent(user.displayName || user.email || 'U')}&background=d97706&color=fff`}
                            alt=""
                            className="user-avatar-sm"
                          />
                          <div>
                            <p className="font-medium text-slate-900">{user.displayName || '—'}</p>
                            <p className="text-xs text-slate-500">{user.email}</p>
                          </div>
                        </div>
                      </td>
                      <td><RoleBadge role={user.role} /></td>
                      <td className="text-slate-600 text-sm">{user.department || '—'}</td>
                      <td className="text-slate-500 text-xs">{formatTimestamp(user.lastLogin) || '—'}</td>
                      <td>
                        <StatusBadge status={user.isActive === false ? 'Deactivated' : 'Active'} />
                      </td>
                      <td className="text-right">
                        <div className="inline-flex gap-2">
                          {user.id !== currentUser?.uid && (
                            <>
                              {user.isActive === false ? (
                                <button type="button" className="btn-secondary py-1.5 px-3 text-xs" onClick={() => handleReactivate(user)}>
                                  Reactivate
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  className="btn-secondary py-1.5 px-3 text-xs text-red-700 border-red-200 hover:bg-red-50"
                                  onClick={() => { setDeactivateTarget(user); setDeactivateReason(''); }}
                                >
                                  Deactivate
                                </button>
                              )}
                            </>
                          )}
                          {(canManageUsers || canChangeRoles) && user.id !== currentUser?.uid && (
                            <button
                              type="button"
                              className="btn-secondary py-1.5 px-3 text-xs"
                              onClick={() => { setEditUser(user); setEditRole(normalizeRole(user.role)); setError(''); }}
                            >
                              Role
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
            <TablePagination pager={memberPages} noun="members" className="border-t border-slate-100" />
          </div>
        </div>
      )}

      {tab === 'invites' && (
        <div className="overflow-x-auto rounded-xl border border-slate-200/80">
          <table className="data-table">
            <thead>
              <tr>
                <th>Email</th>
                <th>Name</th>
                <th>Role</th>
                <th>Invited</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={5}><SkeletonTable rows={3} cols={5} /></td></tr>
              ) : invites.length === 0 ? (
                <tr><td colSpan={5}><EmptyState title="No pending invites" actionLabel="Invite user" onAction={() => setInviteOpen(true)} /></td></tr>
              ) : (
                invitePages.rows.map((inv) => (
                  <tr key={inv.id}>
                    <td className="font-medium text-slate-900">{inv.email}</td>
                    <td className="text-slate-600">{inv.displayName || '—'}</td>
                    <td><RoleBadge role={inv.role} /></td>
                    <td className="text-xs text-slate-500">{formatTimestamp(inv.invitedAt) || '—'}</td>
                    <td className="text-right">
                      <button type="button" className="btn-secondary py-1.5 px-3 text-xs" onClick={() => handleRevokeInvite(inv.email)}>
                        Revoke
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
          <TablePagination pager={invitePages} noun="invites" className="border-t border-slate-100" />
        </div>
      )}

      {tab === 'permissions' && (
        <div className="overflow-x-auto rounded-xl border border-slate-200/80">
          <table className="data-table text-sm">
            <thead>
              <tr>
                <th>Capability</th>
                {ROLE_OPTIONS.map((r) => (
                  <th key={r.value} className="text-center">{r.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {PERMISSION_MATRIX.map((row) => (
                <tr key={row.feature}>
                  <td className="font-medium text-slate-800">{row.feature}</td>
                  {ROLE_OPTIONS.map((r) => (
                    <td key={r.value} className="text-center">
                      {row.roles.includes(r.value) ? (
                        <span className="text-emerald-600 font-bold">✓</span>
                      ) : (
                        <span className="text-slate-300">—</span>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-xs text-slate-500 p-4 border-t border-slate-100">
            Deactivated users cannot access the platform — enforced at login and on every protected route.
          </p>
        </div>
      )}

      {tab === 'audit' && (
        <div className="space-y-2">
          {audit.loading && <SkeletonTable rows={4} cols={2} />}
          {audit.rows.length === 0 && !audit.loading && (
            <p className="text-sm text-slate-500 text-center py-8">No audit events yet.</p>
          )}
          {audit.rows.map((entry) => (
            <div key={entry.id} className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 p-4 rounded-xl border border-slate-100 bg-slate-50/50">
              <div>
                <p className="text-sm font-semibold text-slate-800 capitalize">{entry.action?.replace(/_/g, ' ')}</p>
                <p className="text-xs text-slate-500 mt-0.5">
                  {entry.targetEmail || entry.targetUserId} · by {entry.performedBy || 'system'}
                </p>
              </div>
              <span className="text-xs text-slate-400 shrink-0">{formatTimestamp(entry.timestamp)}</span>
            </div>
          ))}
          <TablePagination pager={audit} noun="audit events" className="rounded-xl border border-slate-100" />
        </div>
      )}

      <ModalShell
        isOpen={inviteOpen}
        onClose={() => !saving && setInviteOpen(false)}
        icon={UserPlusIcon}
        title="Invite teammate"
        subtitle="They'll get access on first SunKing sign-in."
        size="md"
        footer={
          <ModalFooter
            onCancel={() => setInviteOpen(false)}
            submitForm="invite-user-form"
            submitLabel="Send invite"
            loading={saving}
          />
        }
      >
        <form id="invite-user-form" onSubmit={handleInvite} className="space-y-4">
          <ModalFormSection title="Account">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="section-label">Work email *</label>
                <input
                  type="email"
                  required
                  className="form-input"
                  placeholder="name@sunking.com"
                  value={inviteForm.email}
                  onChange={(e) => setInviteForm((p) => ({ ...p, email: e.target.value }))}
                />
              </div>
              <div>
                <label className="section-label">Display name</label>
                <input
                  type="text"
                  className="form-input"
                  value={inviteForm.displayName}
                  onChange={(e) => setInviteForm((p) => ({ ...p, displayName: e.target.value }))}
                />
              </div>
              <div>
                <label className="section-label">Department</label>
                <input
                  type="text"
                  className="form-input"
                  value={inviteForm.department}
                  onChange={(e) => setInviteForm((p) => ({ ...p, department: e.target.value }))}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="section-label">Role *</label>
                <select
                  className="form-input"
                  value={inviteForm.role}
                  onChange={(e) => setInviteForm((p) => ({ ...p, role: e.target.value }))}
                  required
                >
                  {ROLE_OPTIONS.map((r) => (
                    <option key={r.value} value={r.value}>{r.label}</option>
                  ))}
                </select>
              </div>
            </div>
          </ModalFormSection>
        </form>
      </ModalShell>

      <ModalShell
        isOpen={!!editUser}
        onClose={() => !saving && setEditUser(null)}
        title="Change role"
        subtitle={editUser?.email}
        size="sm"
        footer={
          <ModalFooter onCancel={() => setEditUser(null)} submitForm="edit-role-form" submitLabel="Save" loading={saving} />
        }
      >
        <form id="edit-role-form" onSubmit={handleRoleSave}>
          <label className="section-label">Role</label>
          <select className="form-input" value={editRole} onChange={(e) => setEditRole(e.target.value)}>
            {ROLE_OPTIONS.map((r) => (
              <option key={r.value} value={r.value}>{r.label}</option>
            ))}
          </select>
          <p className="text-xs text-slate-500 mt-2">
            Administrators manage users and integrations. Members edit requests. Viewers are read-only.
          </p>
        </form>
      </ModalShell>

      <ModalShell
        isOpen={!!deactivateTarget}
        onClose={() => !saving && setDeactivateTarget(null)}
        title="Deactivate user"
        subtitle={deactivateTarget?.email}
        size="sm"
        footer={
          <ModalFooter
            onCancel={() => setDeactivateTarget(null)}
            onSubmit={handleDeactivate}
            submitLabel={saving ? 'Deactivating…' : 'Deactivate user'}
            variant="danger"
            loading={saving}
          />
        }
      >
        <p className="text-sm text-slate-600 mb-4">
          This user will lose access immediately and be redirected to an account-disabled screen. You can reactivate them later.
        </p>
        <label className="section-label">Reason (optional)</label>
        <input
          type="text"
          className="form-input"
          placeholder="e.g. Left the organization"
          value={deactivateReason}
          onChange={(e) => setDeactivateReason(e.target.value)}
        />
      </ModalShell>
    </div>
  );
}
