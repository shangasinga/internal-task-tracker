import { beforeEach, describe, expect, it, vi } from 'vitest';

const store = vi.hoisted(() => ({ sets: [], added: [] }));

vi.mock('../../firebaseConfig', () => ({ db: { type: 'db' }, auth: {}, analytics: null }));

vi.mock('firebase/firestore', async (importOriginal) => {
  const actual = await importOriginal();
  const ref = (path) => ({ path, id: path.split('/').pop() });
  return {
    ...actual,
    doc: (parent, ...segments) =>
      ref([parent?.path, ...(segments.length ? segments : [`auto-${store.sets.length}`])].filter(Boolean).join('/')),
    collection: (parent, ...segments) => ref([parent?.path, ...segments].filter(Boolean).join('/')),
    getDoc: async () => ({ exists: () => false, data: () => undefined }),
    writeBatch: () => ({
      set: (target, data) => store.sets.push({ path: target.path, data }),
      update: () => {},
      commit: async () => {},
    }),
    addDoc: async (target, data) => {
      store.added.push({ path: target.path, data });
      return { id: 'new' };
    },
    serverTimestamp: () => 'TS',
    increment: (n) => ({ increment: n }),
  };
});

const { updateIntakeTaskStatus } = await import('./taskService');
const { isRequestOverdue } = await import('../utils/requestUtils');

const OVERDUE_SLA = new Date('2026-01-10T12:00:00Z');
const ROW = {
  id: 'REQ-2026-000014',
  ticketNumber: 'REQ-2026-000014',
  status: 'wip',
  priority: 'medium',
  estimated_closure_days: 10,
  slaDueAt: OVERDUE_SLA,
  assigned_to: 'amy@sunking.com',
};

function savedRequest() {
  return store.sets.find((s) => s.path === 'requests/REQ-2026-000014').data;
}

async function save(overrides) {
  await updateIntakeTaskStatus({
    row: ROW,
    status: 'wip',
    priority: 'medium',
    estimatedClosureDays: '10',
    estimatedClosureDate: '2026-12-16',
    observation: '',
    currentUserEmail: 'lead@sunking.com',
    ...overrides,
  });
  return savedRequest();
}

describe('saving the workflow keeps the due date unless the days change', () => {
  beforeEach(() => {
    store.sets.length = 0;
    store.added.length = 0;
  });

  it('changing only the priority keeps the due date and days', async () => {
    const data = await save({ priority: 'high' });
    expect(data).not.toHaveProperty('slaDueAt');
    expect(data).not.toHaveProperty('estimated_closure_days');
    expect(data).not.toHaveProperty('estimated_closure_date');
    expect(data.priority).toBe('high');
  });

  it('changing the days moves the due date', async () => {
    const data = await save({ estimatedClosureDays: '20', estimatedClosureDate: '2026-12-26' });
    expect(data.slaDueAt).toBeInstanceOf(Date);
    expect(data.estimated_closure_days).toBe(20);
    expect(data.estimated_closure_date).toBe('2026-12-26');
  });

  it('sets a due date when a running request never had one', async () => {
    await updateIntakeTaskStatus({
      row: { ...ROW, slaDueAt: null },
      status: 'wip',
      priority: 'medium',
      estimatedClosureDays: '10',
      estimatedClosureDate: '2026-12-16',
      currentUserEmail: 'lead@sunking.com',
    });
    expect(savedRequest().slaDueAt).toBeInstanceOf(Date);
  });

  it('marks solved without days and without touching the saved days', async () => {
    const data = await save({ status: 'solved', estimatedClosureDays: '', estimatedClosureDate: '', observation: 'Done' });
    expect(data.status).toBe('solved');
    expect(data).not.toHaveProperty('estimated_closure_days');
    expect(data).not.toHaveProperty('slaDueAt');
  });
});

describe('overdue badge', () => {
  const now = new Date('2026-02-01T09:00:00');
  it('shows only while the clock runs', () => {
    expect(isRequestOverdue({ ...ROW, status: 'wip' }, now)).toBe(true);
    expect(isRequestOverdue({ ...ROW, status: 'Scoping' }, now)).toBe(true);
    for (const status of ['solved', 'Solved', 'closed', 'on_hold', 'deferred', 'Done']) {
      expect(isRequestOverdue({ ...ROW, status }, now)).toBe(false);
    }
  });

  it('is not overdue before the due day or without one', () => {
    expect(isRequestOverdue({ ...ROW, slaDueAt: new Date('2026-03-01T00:00:00Z') }, now)).toBe(false);
    expect(isRequestOverdue({ status: 'wip' }, now)).toBe(false);
  });
});
