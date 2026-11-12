import { getDocs, limit, query, startAfter } from 'firebase/firestore';

export const PAGE_SIZE = 25;

const toPlain = (d) => ({ id: d.id, ...d.data() });

/**
 * One page from an ordered Firestore query. Reads `pageSize + 1` documents so
 * `hasMore` is known without a second request; the cursor is the last document shown.
 */
export async function fetchCursorPage(orderedQuery, cursor = null, { pageSize = PAGE_SIZE, map = toPlain } = {}) {
  const parts = cursor ? [startAfter(cursor), limit(pageSize + 1)] : [limit(pageSize + 1)];
  const snap = await getDocs(query(orderedQuery, ...parts));
  const docs = snap.docs.slice(0, pageSize);
  return {
    items: docs.map(map),
    cursor: docs[docs.length - 1] || null,
    hasMore: snap.docs.length > pageSize,
    source: 'firestore',
  };
}
