import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../../firebaseConfig';
import { categoryTagError, categoryTagFromName } from './categoryTag';

const CATEGORIES_DOC = doc(db, 'org', 'requestCategories');

export async function fetchRequestCategories() {
  const snap = await getDoc(CATEGORIES_DOC);
  const items = snap.exists() ? snap.data().items : [];
  return Array.isArray(items) ? items : [];
}

export async function addRequestCategory(name, actorEmail) {
  const items = await fetchRequestCategories();
  const error = categoryTagError(name, items);
  if (error) throw new Error(error);
  const next = [
    ...items,
    {
      name: String(name).trim(),
      tag: categoryTagFromName(name),
      createdAt: new Date().toISOString(),
    },
  ];
  await setDoc(
    CATEGORIES_DOC,
    {
      items: next,
      updatedBy: actorEmail || '',
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
  return next;
}

/**
 * Removes a retired category from the picker. Requests already tagged keep
 * their tag and name, so past counts stay readable.
 */
export async function removeRequestCategory(tag, actorEmail) {
  const items = await fetchRequestCategories();
  const next = items.filter((item) => item.tag !== tag);
  if (next.length === items.length) return items;
  await setDoc(
    CATEGORIES_DOC,
    {
      items: next,
      updatedBy: actorEmail || '',
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
  return next;
}
