import { collection, getDocs } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { db } from '../../../../firebaseConfig';
import SkeletonTable from '../../../components/SkeletonTable';
import EmptyState from '../../../components/EmptyState';
import RoleBadge from '../../../components/shared/RoleBadge';
import StatusBadge from '../../../components/shared/StatusBadge';

function EnrolledUsersList() {
  const [enrolledUsers, setEnrolledUsers] = useState([]);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    let mounted = true;
    const fetchEnrolled = async () => {
      setIsLoading(true);
      try {
        const snapshot = await getDocs(collection(db, 'preEnrolledUsers'));
        if (!mounted) return;
        setEnrolledUsers(snapshot.docs.map((d) => ({ id: d.id, ...d.data() })));
      } catch (err) {
        console.error(err);
      } finally {
        if (mounted) setIsLoading(false);
      }
    };
    fetchEnrolled();
    return () => { mounted = false; };
  }, []);

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-500">
        {enrolledUsers.length} pending invitation{enrolledUsers.length !== 1 ? 's' : ''}
      </p>
      <div className="overflow-x-auto rounded-lg border border-slate-200/80">
        <table className="data-table">
          <thead>
            <tr>
              <th>Email</th>
              <th>Display name</th>
              <th>Role</th>
              <th>Invite status</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr><td colSpan={4}><SkeletonTable rows={3} cols={4} /></td></tr>
            ) : enrolledUsers.length === 0 ? (
              <tr>
                <td colSpan={4}>
                  <EmptyState title="No pending invites" description="Invite users from the Invite users tab." />
                </td>
              </tr>
            ) : (
              enrolledUsers.map((row) => (
                <tr key={row.id}>
                  <td className="font-medium text-slate-900">{row.email}</td>
                  <td className="text-slate-600">{row.displayName || '—'}</td>
                  <td><RoleBadge role={row.role} /></td>
                  <td><StatusBadge status={row.status === 'accepted' ? 'Accepted' : 'Pending'} /></td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default EnrolledUsersList;
