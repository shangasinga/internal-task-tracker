import { useQuery } from '@tanstack/react-query';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '../../firebaseConfig';

export async function fetchActiveUsers() {
  const usersRef = collection(db, 'users');
  const snapshot = await getDocs(usersRef);
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .filter((u) => u.isActive !== false)
    .sort((a, b) =>
      (a.displayName || a.email || '').localeCompare(b.displayName || b.email || '')
    );
}

export function usersToSelectOptions(users) {
  return (Array.isArray(users) ? users : []).map((user) => {
    const email = typeof user?.email === 'string' ? user.email : '';
    const name = typeof user?.displayName === 'string' ? user.displayName : '';
    return {
      value: email,
      label: name || (email.includes('@') ? email.split('@')[0] : email),
    };
  }).filter((option) => option.value);
}

export function useActiveUsers() {
  return useQuery({
    queryKey: ['activeUsers'],
    queryFn: fetchActiveUsers,
    staleTime: 10 * 60 * 1000,
  });
}

export async function fetchUsersByRole(role) {
  const usersRef = collection(db, 'users');
  const q = query(usersRef, where('role', '==', role));
  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
}
