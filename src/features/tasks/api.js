import { collection, getDocs, orderBy, query } from 'firebase/firestore';
import { db } from '../../../firebaseConfig';

export async function fetchProjectPhases() {
  const phasesRef = collection(db, 'projectPhases');
  const q = query(phasesRef, orderBy('createdAt', 'desc'));
  const phasesSnapshot = await getDocs(q);

  return phasesSnapshot.docs.map((snapDoc) => ({
    id: snapDoc.id,
    ...snapDoc.data(),
  }));
}

