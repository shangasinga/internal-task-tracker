// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { act, cleanup, fireEvent, render as rtlRender, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

/** Render inside a fresh query cache, as the app does. */
function render(ui) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return rtlRender(createElement(QueryClientProvider, { client }, ui));
}


class FakeTimestamp {
  constructor(iso) {
    this.ms = Date.parse(iso);
    this.seconds = Math.floor(this.ms / 1000);
    this.nanoseconds = 0;
  }
  toDate() {
    return new Date(this.ms);
  }
  toMillis() {
    return this.ms;
  }
}

const stamp = (iso) => new FakeTimestamp(iso);

const store = vi.hoisted(() => ({ collections: {}, role: 'admin' }));

vi.mock('../../../../../firebaseConfig', () => ({ db: { type: 'db' }, auth: {}, analytics: null }));

vi.mock('firebase/firestore', async (importOriginal) => {
  const actual = await importOriginal();
  const ref = (path) => ({ path, id: path.split('/').pop() });
  return {
    ...actual,
    collection: (parent, ...segments) =>
      ref([parent?.path, ...segments].filter(Boolean).join('/')),
    doc: (parent, ...segments) =>
      ref([parent?.path, ...(segments.length ? segments : [`auto-${Math.random()}`])].filter(Boolean).join('/')),
    getDocs: async (target) => {
      const rows = store.collections[target.path] || [];
      return { docs: rows.map((row) => ({ id: row.id, data: () => row.data })) };
    },
    getDoc: async (target) => {
      const row = store.collections[target.path];
      return { exists: () => Boolean(row), data: () => row, id: target.id };
    },
    onSnapshot: () => () => {},
    writeBatch: () => ({ set() {}, update() {}, delete() {}, commit: async () => {} }),
    updateDoc: async () => {},
    addDoc: async () => ({ id: 'new' }),
    setDoc: async () => {},
  };
});

vi.mock('../../../../hooks/AuthContext', () => ({
  useAuth: () => ({
    currentUser: { email: 'admin@sunking.com', getIdToken: async () => 'token' },
    userProfile: { role: store.role, isActive: true },
    loading: false,
  }),
}));

vi.mock('../../../../hooks/useActiveUsers', () => ({
  useActiveUsers: () => ({ data: [{ email: 'member@sunking.com', displayName: 'Member' }] }),
  usersToSelectOptions: (users) => users.map((user) => ({ value: user.email, label: user.displayName })),
}));

const { default: TaskSidePanel } = await import('./TaskSidePanel');
const { normalizeRequest } = await import('../../../../utils/requestUtils');

const REQ = 'REQ-2026-000014';
const base = `requests/${REQ}`;

function seed() {
  store.collections = {
    'org/requestCategories': { items: [{ name: 'Finance', tag: 'finance', createdAt: '2026-11-10T10:00:00Z' }] },
    [`${base}/auditEvents`]: [
      {
        id: 'a1',
        data: {
          eventType: 'request.created',
          actorEmail: 'system:ingest',
          actorType: 'apps_script',
          requestId: REQ,
          ticketNumber: REQ,
          changes: [
            { field: 'status', previousValue: null, newValue: 'scoping' },
            { field: 'ticketNumber', previousValue: null, newValue: REQ },
          ],
          reason: 'Form ingestion',
          createdAt: stamp('2026-11-03T08:00:00Z'),
        },
      },
    ],
    [`${base}/activity`]: [
      {
        id: 'act1',
        data: {
          type: 'assignment',
          assigned_to: 'member@sunking.com',
          assigned_by: 'admin@sunking.com',
          notes: '',
          user: 'admin@sunking.com',
          timestamp: stamp('2026-11-04T08:00:00Z'),
        },
      },
      {
        id: 'act2',
        data: {
          type: 'status_update',
          fromStatus: 'scoping',
          toStatus: 'wip',
          fromPriority: 'medium',
          toPriority: 'high',
          observation: 'Started the extract.',
          estimated_closure_days: 5,
          user: 'member@sunking.com',
          timestamp: stamp('2026-11-05T08:00:00Z'),
        },
      },
      { id: 'act3', data: { type: 'inquiry', subject: 'Need the sheet', user: 'member@sunking.com', timestamp: null } },
    ],
    [`${base}/comments`]: [
      { id: 'c1', data: { body: 'Spoke to finance.', authorEmail: 'member@sunking.com', createdAt: stamp('2026-11-05T09:00:00Z') } },
    ],
    [`${base}/timeLogs`]: [
      { id: 't1', data: { hours: 1.5, note: 'Mapping', userEmail: 'member@sunking.com', loggedAt: stamp('2026-11-05T10:00:00Z') } },
    ],
    [`${base}/communications`]: [
      {
        id: 'm1',
        data: {
          kind: 'follow_up',
          to: ['requester@sunking.com'],
          cc: [],
          subject: 'Need the sheet',
          textBody: 'Please share the sheet.',
          status: 'sent',
          errorMessage: '',
          createdBy: 'member@sunking.com',
          createdAt: stamp('2026-11-06T08:00:00Z'),
        },
      },
    ],
    [`${base}/attachments`]: [],
  };
}

function ingestedRow() {
  return normalizeRequest({
    id: REQ,
    _sourceCollection: 'requests',
    ticketNumber: REQ,
    sourceResponseId: 'resp-1',
    schemaVersion: 2,
    source: 'google_form',
    requestType: 'Workflow improvement',
    systems: ['Tracker', 'Sheets'],
    description: 'Add a weekly report for finance.',
    department: 'Operations',
    countries: ['Nigeria', 'Kenya'],
    requesterEmail: 'requester@sunking.com',
    priority: 'high',
    status: 'wip',
    assignment: { userEmail: 'member@sunking.com', assignedBy: 'admin@sunking.com', reason: 'Please do it' },
    assigned_to: 'member@sunking.com',
    flags: { needsClarification: false, needsRework: false },
    timeRequirementDays: 5,
    submittedAt: stamp('2026-11-03T08:00:00Z'),
    createdAt: stamp('2026-11-03T08:00:00Z'),
    updatedAt: stamp('2026-11-05T08:00:00Z'),
    slaDueAt: stamp('2026-11-17T08:00:00Z'),
  });
}

async function flush() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

describe('request panel tabs', () => {
  let errors;
  beforeEach(() => {
    seed();
    store.role = 'admin';
    errors = [];
    vi.spyOn(console, 'error').mockImplementation((...args) => errors.push(args.map(String).join(' ')));
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  for (const tab of ['Notes', 'Messages', 'Activity']) {
    it(`opens ${tab} on an ingested request without blanking the panel`, async () => {
      render(createElement(TaskSidePanel, { row: ingestedRow(), onClose() {}, onRefresh() {} }));
      await flush();
      expect(screen.getByText('Overview')).toBeTruthy();

      fireEvent.click(screen.getByRole('button', { name: tab }));
      await flush();
      await flush();

      const text = document.body.textContent || '';
      expect(text).not.toContain('could not be shown');
      expect(errors.join('\n')).toBe('');
      if (tab === 'Notes') expect(text).toContain('Spoke to finance.');
      if (tab === 'Messages') expect(text).toContain('Please share the sheet.');
      if (tab === 'Activity') expect(text).toContain('Started the extract.');
    });
  }

  it('shows the inquiry composer to members on Messages', async () => {
    store.role = 'member';
    render(createElement(TaskSidePanel, { row: ingestedRow(), onClose() {}, initialSection: 'messages' }));
    await flush();
    expect(screen.getByRole('button', { name: 'Send formatted inquiry' })).toBeTruthy();
    expect(errors.join('\n')).toBe('');
  });

  it('lets a viewer read Notes, Messages, and Activity', async () => {
    store.role = 'viewer';
    render(createElement(TaskSidePanel, { row: ingestedRow(), onClose() {} }));
    await flush();
    for (const tab of ['Notes', 'Messages', 'Activity']) {
      fireEvent.click(screen.getByRole('button', { name: tab }));
      await flush();
    }
    expect(document.body.textContent).toContain('Started the extract.');
    expect(errors.join('\n')).toBe('');
  });

  it('opens Messages from the Contact requestor button on any tab', async () => {
    render(createElement(TaskSidePanel, { row: ingestedRow(), onClose() {} }));
    await flush();
    fireEvent.click(screen.getByRole('button', { name: 'Notes' }));
    await flush();
    fireEvent.click(screen.getByRole('button', { name: /Contact requestor/ }));
    await flush();
    expect(document.body.textContent).toContain('Please share the sheet.');
    expect(errors.join('\n')).toBe('');
  });

  it('opens the tabs on a legacy tasks record that already has a title', async () => {
    store.collections['tasks/legacy-7/comments'] = [
      { id: 'c9', data: { body: { text: 'Legacy note' }, authorEmail: { email: 'old@sunking.com' }, createdAt: '2025-01-02' } },
    ];
    const row = normalizeRequest({
      id: 'legacy-7',
      _sourceCollection: 'tasks',
      title: 'Legacy row',
      status: 'In Progress',
      assignedTo: { userEmail: 'member@sunking.com' },
      observation: { text: 'old observation' },
      systems: [{ name: 'Sheets' }],
      timestamp: '03/11/2025 10:00:00',
    });
    render(createElement(TaskSidePanel, { row, onClose() {} }));
    await flush();
    for (const tab of ['Notes', 'Messages', 'Activity', 'Overview']) {
      fireEvent.click(screen.getByRole('button', { name: tab }));
      await flush();
    }
    fireEvent.click(screen.getByRole('button', { name: 'Notes' }));
    await flush();
    expect(document.body.textContent).toContain('Legacy note');
    expect(document.body.textContent).not.toContain('could not be shown');
  });
});
