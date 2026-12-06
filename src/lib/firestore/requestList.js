import {
  collection,
  getCountFromServer,
  getDocs,
  limit,
  orderBy,
  query,
  startAfter,
  where,
} from 'firebase/firestore';
import { db } from '../../../firebaseConfig';
import { normalizeRequest, assigneeEmail, getRequestPriority, isHandledByOthers } from '../../utils/requestUtils';
import { normalizeRequestStatus, statusToDisplay } from '../../constants/taskConstants';
import { fetchAllRequests } from './requestRepository';
import { PAGE_SIZE } from './paging';

export { searchTerms } from '../searchTerms';

export const LIST_PAGE_SIZE = PAGE_SIZE;
const MAX_IN_VALUES = 30;

/** Start and end (exclusive) of a 'YYYY-MM' month or a 'YYYY' year in the user's local time, or null. */
export function monthRange(month) {
  const match = /^(\d{4})(?:-(\d{2}))?$/.exec(String(month || ''));
  if (!match) return null;
  const year = Number(match[1]);
  if (!match[2]) return { start: new Date(year, 0, 1), end: new Date(year + 1, 0, 1) };
  const index = Number(match[2]) - 1;
  if (index < 0 || index > 11) return null;
  return { start: new Date(year, index, 1), end: new Date(year, index + 1, 1) };
}

function sortDirection(sort) {
  return sort === 'asc' ? 'asc' : 'desc';
}

/**
 * Firestore constraints for one list view. Each filter is an exact match on a
 * field the backend keeps normalised, so a page always holds real matches.
 * The month is a range on submittedAt, the same field the list is ordered by.
 */
export function listConstraints({ view = 'all', me = '', teammates = [], status = '', priority = '', classification = '', terms = [], month = '' }) {
  const constraints = [];
  const self = String(me || '').toLowerCase();
  if (view === 'mine') constraints.push(where('assigneeKey', '==', self));
  if (view === 'others') {
    const others = teammates.map((e) => String(e).toLowerCase()).filter((e) => e && e !== self);
    if (others.length && others.length <= MAX_IN_VALUES) constraints.push(where('assigneeKey', 'in', others));
    else constraints.push(where('assigneeKey', 'not-in', [self || 'unassigned', 'unassigned']));
  }
  if (status) constraints.push(where('statusKey', '==', normalizeRequestStatus(status)));
  if (priority) constraints.push(where('priorityKey', '==', String(priority).toLowerCase()));
  if (classification === 'project') constraints.push(where('classKey', '==', 'project'));
  if (terms[0]) constraints.push(where('searchKeywords', 'array-contains', terms[0]));
  const range = monthRange(month);
  if (range) constraints.push(where('submittedAt', '>=', range.start), where('submittedAt', '<', range.end));
  return constraints;
}

function toRow(docSnap) {
  const data = docSnap.data() || {};
  const { id: _ignored, ...fields } = data;
  const row = normalizeRequest({ ...fields, id: docSnap.id, _sourceCollection: 'requests' });
  return { ...row, status: statusToDisplay(row.status), request_status: statusToDisplay(row.status) };
}

function matchesExtraTerms(docSnap, terms) {
  if (terms.length < 2) return true;
  const stored = docSnap.get('searchKeywords');
  const words = new Set(Array.isArray(stored) ? stored : []);
  return terms.slice(1).every((term) => words.has(term));
}

/**
 * Only a missing or still-building composite index may fall back to reading
 * every request in the browser. Any other error (permissions, network, quota)
 * is shown to the user instead: falling back on those would make every open
 * tab download the whole collection at once.
 */
export function isMissingIndex(err) {
  return err?.code === 'failed-precondition' && /index/i.test(String(err?.message || ''));
}

let allRowsCache = null;
async function allRows() {
  if (allRowsCache && Date.now() - allRowsCache.at < 60 * 1000) return allRowsCache.items;
  const { items } = await fetchAllRequests();
  const rows = items.map((t) => ({ ...t, status: statusToDisplay(t.status), request_status: statusToDisplay(t.status) }));
  allRowsCache = { at: Date.now(), items: rows };
  return rows;
}

function haystack(row) {
  return [
    row.ticketNumber, row.row_id, row.id, row.title, row.description, row.improvement_description,
    row.requestType, row.type, row.improvement_type, row.department, row.categoryName,
    assigneeEmail(row.assigned_to || row.assignedTo || row.assignment),
  ]
    .map((v) => (Array.isArray(v) ? v.join(' ') : String(v ?? '')))
    .join(' ')
    .toLowerCase();
}

function createdMillis(row) {
  const value = row.submittedAt || row.createdAt || row.timestamp;
  if (value?.toMillis) return value.toMillis();
  const parsed = value instanceof Date ? value.getTime() : Date.parse(String(value || ''));
  return Number.isFinite(parsed) ? parsed : 0;
}

/** Browser-side filtering used only while a Firestore index is still building. */
export function filterRowsLocally(rows, { view = 'all', me = '', status = '', priority = '', classification = '', terms = [], month = '', sort = 'desc' }) {
  const self = String(me || '').toLowerCase();
  const range = monthRange(month);
  const direction = sortDirection(sort) === 'asc' ? 1 : -1;
  return rows.filter((row) => {
    if (range) {
      const created = createdMillis(row);
      if (created < range.start.getTime() || created >= range.end.getTime()) return false;
    }
    const assignee = assigneeEmail(row.assigned_to || row.assignedTo || row.assignment).toLowerCase();
    if (view === 'mine' && assignee !== self) return false;
    if (view === 'others' && !isHandledByOthers(row, self)) return false;
    if (status && normalizeRequestStatus(row.status) !== normalizeRequestStatus(status)) return false;
    if (priority && getRequestPriority(row).toLowerCase() !== String(priority).toLowerCase()) return false;
    if (classification === 'project') {
      const days = Number(row.timeRequirementDays || row.estimated_closure_days || 0);
      if (row.classification !== 'project' && !(days >= 30 && days <= 90)) return false;
    }
    if (terms.length) {
      const text = haystack(row);
      if (!terms.every((term) => text.includes(term))) return false;
    }
    return true;
  }).sort((a, b) => direction * (createdMillis(a) - createdMillis(b)));
}

/**
 * One page of 25. `cursor` is the last document of the previous page, or a
 * numeric offset when the page came from the browser-side fallback.
 */
export async function fetchRequestListPage(filters, cursor = null) {
  if (typeof cursor !== 'number') {
    try {
      const constraints = [...listConstraints(filters), orderBy('submittedAt', sortDirection(filters.sort))];
      if (cursor) constraints.push(startAfter(cursor));
      constraints.push(limit(LIST_PAGE_SIZE + 1));
      const snap = await getDocs(query(collection(db, 'requests'), ...constraints));
      const docs = snap.docs.slice(0, LIST_PAGE_SIZE);
      return {
        items: docs.filter((d) => matchesExtraTerms(d, filters.terms || [])).map(toRow),
        cursor: docs[docs.length - 1] || null,
        hasMore: snap.docs.length > LIST_PAGE_SIZE,
        source: 'firestore',
      };
    } catch (err) {
      if (!isMissingIndex(err) || filters.status) throw err;
      console.warn('Request list index not ready; filtering in the browser.', err.message);
    }
  }
  if (filters.status) {
    throw new Error('Status is filtered in Firestore.');
  }
  const offset = typeof cursor === 'number' ? cursor : 0;
  const rows = filterRowsLocally(await allRows(), filters);
  return {
    items: rows.slice(offset, offset + LIST_PAGE_SIZE),
    cursor: offset + LIST_PAGE_SIZE,
    hasMore: rows.length > offset + LIST_PAGE_SIZE,
    source: 'browser',
    total: rows.length,
  };
}

const OPEN_STATUS_KEYS = ['scoping', 'wip'];
export const ACTIVE_STATUS_KEYS = ['scoping', 'wip', 'on_hold', 'deferred'];
export const MY_ACTIVE_CAP = 300;

/**
 * Every active request assigned to one person, in one query (capped), so My
 * Work can order the whole queue by urgency instead of one page at a time.
 * Search and month are applied in the browser on this small set.
 */
export async function fetchMyActiveRequests(me, { terms = [], month = '' } = {}) {
  const self = String(me || '').toLowerCase();
  if (!self) return { rows: [], capped: false };
  const snap = await getDocs(
    query(
      collection(db, 'requests'),
      where('assigneeKey', '==', self),
      where('statusKey', 'in', ACTIVE_STATUS_KEYS),
      orderBy('submittedAt', 'desc'),
      limit(MY_ACTIVE_CAP)
    )
  );
  const rows = filterRowsLocally(snap.docs.map(toRow), { terms, month });
  return { rows, capped: snap.size >= MY_ACTIVE_CAP };
}
const PAUSED_STATUS_KEYS = ['on_hold', 'deferred'];

/** Overdue and paused totals for one assignee, counted in Firestore. */
export async function countAssigneeHealth(me) {
  const self = String(me || '').toLowerCase();
  const base = [collection(db, 'requests'), where('assigneeKey', '==', self)];
  try {
    const [paused, overdue] = await Promise.all([
      getCountFromServer(query(...base, where('statusKey', 'in', PAUSED_STATUS_KEYS))),
      getCountFromServer(
        query(...base, where('statusKey', 'in', OPEN_STATUS_KEYS), where('slaDueAt', '<', new Date()))
      ),
    ]);
    return { paused: paused.data().count, overdue: overdue.data().count };
  } catch (err) {
    if (!isMissingIndex(err)) throw err;
    const mine = filterRowsLocally(await allRows(), { view: 'mine', me: self });
    const now = Date.now();
    return {
      paused: mine.filter((row) => PAUSED_STATUS_KEYS.includes(normalizeRequestStatus(row.status))).length,
      overdue: mine.filter((row) => {
        const due = row.slaDueAt?.toMillis?.() || 0;
        return OPEN_STATUS_KEYS.includes(normalizeRequestStatus(row.status)) && due > 0 && due < now;
      }).length,
    };
  }
}

export async function countRequestList(filters) {
  try {
    const snap = await getCountFromServer(query(collection(db, 'requests'), ...listConstraints(filters)));
    return snap.data().count;
  } catch (err) {
    if (!isMissingIndex(err) || filters.status) throw err;
    return filterRowsLocally(await allRows(), filters).length;
  }
}
