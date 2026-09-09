import { collection, doc, getDocs, updateDoc } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { db } from '../../../../firebaseConfig';
import SkeletonTable from '../../../components/SkeletonTable';
import EmptyState from '../../../components/EmptyState';
import RoleBadge from '../../../components/shared/RoleBadge';
import ModalShell from '../../../components/shared/ModalShell';
import ModalFooter from '../../../components/shared/ModalFooter';
import ModalAlert from '../../../components/shared/ModalAlert';
import StatusBadge from '../../../components/shared/StatusBadge';

import { ROLE_OPTIONS, ROLES as ROLE_VALUES } from '../../../constants/roles';

const USER_ROLES = ROLE_OPTIONS;

function ActiveUserMgt() {
  const [isLoading, setIsLoading] = useState(false);
  const [activeUsers, setActiveUsers] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [userRole, setUserRole] = useState(null);
  const [selectedUser, setSelectedUser] = useState(null);
  const [isSuccess, setIsSuccess] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    let mounted = true;
    const fetchUsers = async () => {
      setIsLoading(true);
      try {
        const snapshot = await getDocs(collection(db, 'users'));
        if (!mounted) return;
        setActiveUsers(snapshot.docs.map((d) => ({ id: d.id, ...d.data() })));
      } catch (err) {
        console.error(err);
      } finally {
        if (mounted) setIsLoading(false);
      }
    };
    fetchUsers();
    return () => { mounted = false; };
  }, []);

  const filtered = activeUsers.filter((u) => {
    const q = search.toLowerCase();
    if (!q) return true;
    return (
      (u.email || '').toLowerCase().includes(q) ||
      (u.displayName || '').toLowerCase().includes(q)
    );
  });

  const handleModalShow = (user) => {
    setSelectedUser(user);
    setUserRole(user.role || ROLE_VALUES.VIEWER);
    setError('');
    setIsSuccess(false);
    setShowModal(true);
  };

  const handleRoleUpdate = async (e) => {
    e.preventDefault();
    if (!selectedUser) return;
    setIsLoading(true);
    setError('');
    try {
      await updateDoc(doc(db, 'users', selectedUser.id), { role: userRole });
      setActiveUsers((prev) =>
        prev.map((u) => (u.id === selectedUser.id ? { ...u, role: userRole } : u))
      );
      setIsSuccess(true);
      setTimeout(() => {
        setIsSuccess(false);
        setShowModal(false);
      }, 1200);
    } catch (err) {
      setError(err.message || 'Failed to update role. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const toggleActive = async (user) => {
    const next = user.isActive === false;
    try {
      await updateDoc(doc(db, 'users', user.id), { isActive: next });
      setActiveUsers((prev) =>
        prev.map((u) => (u.id === user.id ? { ...u, isActive: next } : u))
      );
    } catch (err) {
      console.error(err);
      setError(err.message || 'Failed to update user status');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <p className="text-sm text-slate-500">{filtered.length} active user{filtered.length !== 1 ? 's' : ''}</p>
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by name or email…"
          className="form-input sm:max-w-xs"
        />
      </div>

      <div className="overflow-x-auto rounded-lg border border-slate-200/80">
        <table className="data-table">
          <thead>
            <tr>
              <th>User</th>
              <th>Email</th>
              <th>Role</th>
              <th>Status</th>
              <th className="text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr>
                <td colSpan={5}>
                  <SkeletonTable rows={4} cols={5} />
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={5}>
                  <EmptyState title="No users found" description="Users appear here after their first login." />
                </td>
              </tr>
            ) : (
              filtered.map((row) => (
                <tr key={row.id}>
                  <td>
                    <div className="flex items-center gap-3">
                      <img
                        src={row.photoURL || `https://ui-avatars.com/api/?name=${encodeURIComponent(row.displayName || row.email || 'U')}&background=d97706&color=fff`}
                        alt=""
                        className="user-avatar-sm"
                      />
                      <span className="font-medium text-slate-900">{row.displayName || '—'}</span>
                    </div>
                  </td>
                  <td className="text-slate-600">{row.email}</td>
                  <td><RoleBadge role={row.role} /></td>
                  <td>
                    <StatusBadge status={row.isActive === false ? 'Inactive' : 'Active'} />
                  </td>
                  <td className="text-right">
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => toggleActive(row)}
                        className="btn-secondary py-1.5 px-3 text-xs"
                      >
                        {row.isActive === false ? 'Reactivate' : 'Deactivate'}
                      </button>
                      <button type="button" onClick={() => handleModalShow(row)} className="btn-secondary py-1.5 px-3 text-xs">
                        Change role
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <ModalShell
        isOpen={showModal}
        onClose={() => !isLoading && setShowModal(false)}
        title="Update user role"
        subtitle={selectedUser?.email}
        size="sm"
        footer={
          <ModalFooter
            onCancel={() => !isLoading && setShowModal(false)}
            submitForm="role-update-form"
            submitLabel="Save changes"
            loading={isLoading}
          />
        }
      >
        <ModalAlert type="success" message={isSuccess ? 'Role updated successfully.' : null} />
        <ModalAlert type="error" message={error} />
        <form id="role-update-form" onSubmit={handleRoleUpdate} className="space-y-4">
          <div>
            <label htmlFor="userRole" className="form-label">Role</label>
            <select
              id="userRole"
              name="userRole"
              value={userRole || ''}
              onChange={(e) => setUserRole(e.target.value)}
              className="form-input"
            >
              {USER_ROLES.map((r) => (
                <option key={r.value} value={r.value}>{r.label}</option>
              ))}
            </select>
          </div>
        </form>
      </ModalShell>
    </div>
  );
}

export default ActiveUserMgt;
