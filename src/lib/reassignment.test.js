import { beforeEach, describe, expect, it, vi } from 'vitest';

const store = vi.hoisted(() => ({ docs: {}, sets: [], added: [], pages: [] }));

vi.mock('../../firebaseConfig', () => ({ db: { type: 'db' }, auth: {}, analytics: null }));

vi.mock('firebase/firestore', async (importOriginal) => {
  const actual = await importOriginal();
  const ref = (path) => ({ path, id: path.split('/').pop() });
  return {
    ...actual,
    doc: (parent, ...segments) =>
      ref([parent?.path, ...(segments.length ? segments : [`auto-${store.sets.length}`])].filter(Boolean).join('/')),
    collection: (parent, ...segments) => ref([parent?.path, ...segments].filter(Boolean).join('/')),
    getDoc: async (target) => {
      const data = store.docs[target.path];
      return { exists: () => Boolean(data), data: () => data, id: target.id };
    },
    getDocs: async () => {
      const page = store.pages.shift() || [];
      return { empty: page.length === 0, docs: page.map((id) => ({ id, data: () => ({ ticketNumber: id }) })) };
    },
    writeBatch: () => ({
      set: (target, data) => store.sets.push({ path: target.path, data }),
      update: () => {},
      commit: async () => {},
    }),
    addDoc: async (target, data) => {
      store.added.push({ path: target.path, data });
      return { id: 'new' };
    },
    query: (target, ...constraints) => ({ ...target, constraints }),
    orderBy: (field, dir) => ({ orderBy: field, dir }),
    limit: (n) => ({ limit: n }),
    startAfter: (cursor) => ({ startAfter: cursor }),
    where: (field, op, value) => ({ where: [field, op, value] }),
    serverTimestamp: () => 'TS',
    increment: (n) => ({ increment: n }),
  };
});

const { assignIntakeTask } = await import('./taskService');
const { fetchAllRequests } = await import('./firestore/requestRepository');
const { isHandledByOthers } = await import('../utils/requestUtils');

const ROW = { id: 'REQ-2026-000020', ticketNumber: 'REQ-2026-000020', _sourceCollection: 'requests', description: 'Weekly file' };

beforeEach(() => {
  store.docs = {};
  store.sets = [];
  store.added = [];
  store.pages = [];
});

const notifications = () => store.added.filter((a) => a.path === 'notifications').map((a) => a.data);
const outbox = () => store.added.filter((a) => a.path === 'webhookOutbox').map((a) => a.data.payload);

describe('reassigning a request', () => {
  it('notifies the previous assignee and records the handover', async () => {
    store.docs['requests/REQ-2026-000020'] = { assigned_to: 'Old.Owner@sunking.com', status: 'wip' };
    await assignIntakeTask({
      row: ROW,
      assignedTo: 'new.owner@sunking.com',
      assignedBy: 'lead@sunking.com',
      notes: 'Covering leave',
      currentUserEmail: 'lead@sunking.com',
    });

    const update = store.sets.find((s) => s.path === 'requests/REQ-2026-000020').data;
    expect(update.assigned_to).toBe('new.owner@sunking.com');
    expect(update.assignedTo).toBe('new.owner@sunking.com');
    expect(update.previous_assignee).toBe('old.owner@sunking.com');

    const activity = store.sets.find((s) => s.path.startsWith('requests/REQ-2026-000020/activity')).data;
    expect(activity.type).toBe('reassignment');
    expect(activity.previous_assignee).toBe('old.owner@sunking.com');

    const recipients = notifications().map((n) => n.recipientEmail);
    expect(recipients).toEqual(['new.owner@sunking.com', 'old.owner@sunking.com']);
    const toOld = notifications().find((n) => n.recipientEmail === 'old.owner@sunking.com');
    expect(toOld.title).toBe('Reassigned REQ-2026-000020');
    expect(toOld.body).toContain('new.owner@sunking.com');

    expect(outbox()[0]).toMatchObject({ previous_assignee: 'old.owner@sunking.com', reassigned: 'yes' });
  });

  it('sends one notification on a first assignment', async () => {
    store.docs['requests/REQ-2026-000020'] = { status: 'scoping' };
    await assignIntakeTask({
      row: ROW,
      assignedTo: 'new.owner@sunking.com',
      assignedBy: 'lead@sunking.com',
      currentUserEmail: 'lead@sunking.com',
    });
    expect(notifications().map((n) => n.recipientEmail)).toEqual(['new.owner@sunking.com']);
    expect(store.sets.find((s) => s.path.includes('/activity')).data.type).toBe('assignment');
    expect(outbox()[0]).toMatchObject({ previous_assignee: '', reassigned: 'no' });
  });

  it('does not treat saving the same assignee as a reassignment', async () => {
    store.docs['requests/REQ-2026-000020'] = { assigned_to: 'new.owner@sunking.com' };
    await assignIntakeTask({
      row: ROW,
      assignedTo: 'new.owner@sunking.com',
      assignedBy: 'lead@sunking.com',
      currentUserEmail: 'lead@sunking.com',
    });
    expect(notifications()).toHaveLength(1);
    expect(store.sets.find((s) => s.path.includes('/activity')).data.type).toBe('assignment');
  });
});

describe('loading requests for the list', () => {
  it('reads every page instead of stopping at the first', async () => {
    const page = (start, n) => Array.from({ length: n }, (_, i) => `REQ-${start + i}`);
    store.pages = [page(0, 250), page(250, 250), page(500, 40)];
    const { items, source } = await fetchAllRequests();
    expect(source).toBe('requests');
    expect(items).toHaveLength(540);
    expect(store.pages).toHaveLength(0);
  });
});

describe('Handled by others', () => {
  it('keeps requests assigned to a teammate in any status', () => {
    const me = 'me@sunking.com';
    expect(isHandledByOthers({ assigned_to: 'amy@sunking.com', status: 'solved' }, me)).toBe(true);
    expect(isHandledByOthers({ assignment: { userEmail: 'amy@sunking.com' }, status: 'deferred' }, me)).toBe(true);
    expect(isHandledByOthers({ assigned_to: 'Me@sunking.com' }, me)).toBe(false);
    expect(isHandledByOthers({ assigned_to: '' }, me)).toBe(false);
    expect(isHandledByOthers({ assigned_to: 'unassigned' }, me)).toBe(false);
  });
});
