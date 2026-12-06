import { readFileSync } from 'node:fs';
import { vi } from 'vitest';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, setDoc, Timestamp } from 'firebase/firestore';
import { requestIndexFields } from '../../functions/src/shared/requestIndex';

const holder = vi.hoisted(() => ({ db: null }));

vi.mock('../../firebaseConfig', () => ({
  get db() {
    return holder.db;
  },
  auth: {},
  analytics: null,
}));

const { fetchRequestListPage, countRequestList, countAssigneeHealth, searchTerms, LIST_PAGE_SIZE } = await import(
  '../../src/lib/firestore/requestList'
);
const { fetchUserAuditLogPage, countUserAuditLogs } = await import('../../src/lib/userService');
const { fetchSimilarSolved } = await import('../../src/lib/firestore/similarRequests');

const ME = 'me@sunking.com';
const ADMIN = 'admin@sunking.com';
const TEAM = ['amy@sunking.com', 'ben@sunking.com'];
const STATUSES = ['scoping', 'In Progress', 'on_hold', 'deferred', 'solved'];
const DAY = 86400000;

function seedRequest(i) {
  const assignee = i % 3 === 0 ? ME : i % 3 === 1 ? TEAM[i % 2] : '';
  const data = {
    ticketNumber: `REQ-2026-${String(i + 1).padStart(6, '0')}`,
    description: i === 7 ? 'Automate stock reconciliation for Kenya warehouses' : `Request number ${i + 1}`,
    ...(i === 7 ? { requesterEmail: 'jane.wanjiru@sunking.com', systems: ['NetSuite'], department: 'Finance' } : {}),
    status: STATUSES[i % STATUSES.length],
    priority: i % 4 === 0 ? 'high' : 'medium',
    submittedAt: Timestamp.fromMillis(Date.UTC(2026, 9, 1, 12) + i * DAY),
    slaDueAt: Timestamp.fromMillis(Date.now() + (i % 2 === 0 ? -DAY : DAY)),
    ...(assignee ? { assigned_to: assignee } : {}),
  };
  return { ...data, ...requestIndexFields(data) };
}

describe('request list queries against Firestore', () => {
  let testEnv;
  const TOTAL = 60;

  beforeAll(async () => {
    testEnv = await initializeTestEnvironment({
      projectId: 'demo-bms-request-list',
      firestore: { rules: readFileSync('firestore.rules', 'utf8') },
    });
    await testEnv.clearFirestore();
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore();
      await setDoc(doc(db, `users/${ME}`), { email: ME, role: 'member', status: 'active', isActive: true });
      await setDoc(doc(db, `users/${ADMIN}`), { email: ADMIN, role: 'admin', status: 'active', isActive: true });
      for (let i = 0; i < 30; i += 1) {
        await setDoc(doc(db, `userAuditLogs/log${String(i).padStart(2, '0')}`), {
          action: 'role_changed',
          performedBy: ADMIN,
          timestamp: Timestamp.fromMillis(Date.parse('2026-11-01T00:00:00Z') + i * 1000),
        });
      }
      for (let i = 0; i < TOTAL; i += 1) {
        const data = seedRequest(i);
        await setDoc(doc(db, `requests/${data.ticketNumber}`), data);
      }
    });
    holder.db = testEnv.authenticatedContext('me-uid', { email: ME, email_verified: true }).firestore();
  });

  afterAll(async () => {
    await testEnv.clearFirestore();
    await testEnv.cleanup();
  });

  it('pages 25 at a time, newest first, with Next and Previous cursors', async () => {
    const first = await fetchRequestListPage({ view: 'all' }, null);
    expect(first.source).toBe('firestore');
    expect(first.items).toHaveLength(LIST_PAGE_SIZE);
    expect(first.items[0].ticketNumber).toBe('REQ-2026-000060');
    expect(first.hasMore).toBe(true);

    const second = await fetchRequestListPage({ view: 'all' }, first.cursor);
    expect(second.items).toHaveLength(LIST_PAGE_SIZE);
    expect(second.items[0].ticketNumber).toBe('REQ-2026-000035');

    const third = await fetchRequestListPage({ view: 'all' }, second.cursor);
    expect(third.items).toHaveLength(TOTAL - 2 * LIST_PAGE_SIZE);
    expect(third.hasMore).toBe(false);
    expect(await countRequestList({ view: 'all' })).toBe(TOTAL);
  });

  it('filters My queue, Handled by others, status, and priority in Firestore', async () => {
    const mine = await fetchRequestListPage({ view: 'mine', me: ME }, null);
    expect(mine.items.length).toBe(20);
    expect(mine.items.every((r) => r.assigned_to === ME)).toBe(true);

    const others = await fetchRequestListPage({ view: 'others', me: ME, teammates: [ME, ...TEAM] }, null);
    expect(others.items.length).toBe(20);
    expect(others.items.every((r) => TEAM.includes(r.assigned_to))).toBe(true);

    const solvedByOthers = { view: 'others', me: ME, teammates: TEAM, status: 'Solved' };
    const solved = await fetchRequestListPage(solvedByOthers, null);
    expect(solved.items.length).toBeGreaterThan(0);
    expect(solved.items.every((r) => r.status === 'Solved' && TEAM.includes(r.assigned_to))).toBe(true);
    expect(await countRequestList(solvedByOthers)).toBe(solved.items.length);

    const wipHigh = await fetchRequestListPage({ view: 'all', status: 'WIP', priority: 'high' }, null);
    expect(wipHigh.items.every((r) => r.status === 'WIP' && r.priority === 'high')).toBe(true);
  });

  it('searches the keyword index, including ticket numbers and multiple words', async () => {
    const byWords = await fetchRequestListPage({ view: 'all', terms: searchTerms('wanjiru netsui') }, null);
    expect(byWords.items.map((r) => r.ticketNumber)).toEqual(['REQ-2026-000008']);

    const byDepartment = await fetchRequestListPage({ view: 'all', terms: searchTerms('financ') }, null);
    expect(byDepartment.items.map((r) => r.ticketNumber)).toEqual(['REQ-2026-000008']);

    const notDescription = await fetchRequestListPage({ view: 'all', terms: searchTerms('reconciliation') }, null);
    expect(notDescription.items).toHaveLength(0);

    const byTicket = await fetchRequestListPage({ view: 'all', terms: searchTerms('REQ-2026-000042') }, null);
    expect(byTicket.items.map((r) => r.ticketNumber)).toEqual(['REQ-2026-000042']);

    const bySerial = await fetchRequestListPage({ view: 'all', terms: searchTerms('42') }, null);
    expect(bySerial.items.map((r) => r.ticketNumber)).toContain('REQ-2026-000042');

    const none = await fetchRequestListPage({ view: 'all', terms: searchTerms('zzzz') }, null);
    expect(none.items).toHaveLength(0);
  });

  it('falls back to "anyone except me" when the team is larger than 30', async () => {
    const bigTeam = [...TEAM, ...Array.from({ length: 40 }, (_, i) => `person${i}@sunking.com`)];
    const filters = { view: 'others', me: ME, teammates: bigTeam };
    const others = await fetchRequestListPage(filters, null);
    expect(others.source).toBe('firestore');
    expect(others.items).toHaveLength(20);
    expect(others.items.every((r) => TEAM.includes(r.assigned_to))).toBe(true);
    expect(await countRequestList(filters)).toBe(20);
  });

  it('searches within one person\'s queue', async () => {
    const mine = await fetchRequestListPage({ view: 'mine', me: ME, terms: searchTerms('REQ-2026-000004') }, null);
    expect(mine.items.map((r) => r.ticketNumber)).toEqual(['REQ-2026-000004']);
    const notMine = await fetchRequestListPage({ view: 'mine', me: ME, terms: searchTerms('REQ-2026-000005') }, null);
    expect(notMine.items).toHaveLength(0);
  });

  it('pages the audit log 25 at a time, newest first, for an administrator', async () => {
    const memberDb = holder.db;
    holder.db = testEnv.authenticatedContext('admin-uid', { email: ADMIN, email_verified: true }).firestore();
    try {
      const first = await fetchUserAuditLogPage(null);
      expect(first.items).toHaveLength(25);
      expect(first.items[0].id).toBe('log29');
      expect(first.hasMore).toBe(true);
      const second = await fetchUserAuditLogPage(first.cursor);
      expect(second.items.map((e) => e.id)).toEqual(['log04', 'log03', 'log02', 'log01', 'log00']);
      expect(second.hasMore).toBe(false);
      expect(await countUserAuditLogs()).toBe(30);
    } finally {
      holder.db = memberDb;
    }
  });

  it('filters by the month a request was created, with paging and counts', async () => {
    const october = { view: 'all', month: '2026-10' };
    const first = await fetchRequestListPage(october, null);
    expect(first.items).toHaveLength(25);
    expect(first.items[0].ticketNumber).toBe('REQ-2026-000031');
    const second = await fetchRequestListPage(october, first.cursor);
    expect(second.items.map((r) => r.ticketNumber)).toEqual(
      ['000006', '000005', '000004', '000003', '000002', '000001'].map((n) => `REQ-2026-${n}`)
    );
    expect(second.hasMore).toBe(false);
    expect(await countRequestList(october)).toBe(31);
    expect(await countRequestList({ view: 'all', month: '2026-11' })).toBe(29);
    expect(await countRequestList({ view: 'all', month: '2026-12' })).toBe(0);
    expect(await countRequestList({ view: 'all', month: '2026' })).toBe(60);
    expect(await countRequestList({ view: 'all', month: '2025' })).toBe(0);
  });

  it('sorts oldest first and combines the month with the other filters', async () => {
    const oldest = await fetchRequestListPage({ view: 'all', sort: 'asc' }, null);
    expect(oldest.items[0].ticketNumber).toBe('REQ-2026-000001');
    const next = await fetchRequestListPage({ view: 'all', sort: 'asc' }, oldest.cursor);
    expect(next.items[0].ticketNumber).toBe('REQ-2026-000026');

    const mineInNovember = await fetchRequestListPage({ view: 'mine', me: ME, month: '2026-11', sort: 'asc' }, null);
    const novemberMine = Array.from({ length: TOTAL }, (_, i) => i).filter((i) => i >= 31 && i % 3 === 0);
    expect(mineInNovember.items.map((r) => r.ticketNumber)).toEqual(
      novemberMine.map((i) => `REQ-2026-${String(i + 1).padStart(6, '0')}`)
    );

    const solvedByOthersInOctober = { view: 'others', me: ME, teammates: TEAM, status: 'Solved', month: '2026-10' };
    const solved = await fetchRequestListPage(solvedByOthersInOctober, null);
    expect(solved.items.length).toBeGreaterThan(0);
    expect(solved.items.every((r) => r.status === 'Solved' && TEAM.includes(r.assigned_to))).toBe(true);

    const bigTeam = { view: 'others', me: ME, teammates: Array.from({ length: 40 }, (_, i) => `p${i}@sunking.com`), month: '2026-11' };
    const others = await fetchRequestListPage(bigTeam, null);
    expect(others.items.every((r) => TEAM.includes(r.assigned_to))).toBe(true);
    expect(await countRequestList(bigTeam)).toBe(others.items.length);

    const searched = await fetchRequestListPage({ view: 'all', terms: searchTerms('REQ-2026-000008'), month: '2026-10' }, null);
    expect(searched.items.map((r) => r.ticketNumber)).toEqual(['REQ-2026-000008']);
    const wrongMonth = await fetchRequestListPage({ view: 'all', terms: searchTerms('REQ-2026-000008'), month: '2026-11' }, null);
    expect(wrongMonth.items).toHaveLength(0);
  });

  it('counts overdue and paused work for one person', async () => {
    const health = await countAssigneeHealth(ME);
    const mine = Array.from({ length: TOTAL }, (_, i) => seedRequest(i)).filter((r) => r.assigneeKey === ME);
    expect(health.paused).toBe(mine.filter((r) => ['on_hold', 'deferred'].includes(r.statusKey)).length);
    expect(health.overdue).toBe(
      mine.filter((r) => ['scoping', 'wip'].includes(r.statusKey) && r.slaDueAt.toMillis() < Date.now()).length
    );
  });

  it('finds solved requests that look like an open one, best match first', async () => {
    const solved = (ticket, description, links = []) => {
      const data = {
        ticketNumber: ticket,
        description,
        status: 'solved',
        assigned_to: TEAM[0],
        submittedAt: Timestamp.fromMillis(Date.UTC(2025, 5, 1)),
        implementationDocumentation: { additionalTools: [{ tool: 'other', customSoftwareName: 'Sheet', links }] },
      };
      return { ...data, ...requestIndexFields(data) };
    };
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore();
      const rows = [
        solved('REQ-2025-000001', 'Stock reconciliation report for Nigeria warehouses', [{ label: 'Recon sheet', url: 'https://docs.google.com/recon' }]),
        solved('REQ-2025-000002', 'Monthly stock count'),
        solved('REQ-2025-000003', 'Payroll export'),
      ];
      for (const row of rows) await setDoc(doc(db, `requests/${row.ticketNumber}`), row);
    });
    const open = { id: 'REQ-2026-000008', title: 'Automate stock reconciliation', description: 'Automate stock reconciliation for Kenya warehouses' };
    const similar = await fetchSimilarSolved(open);
    expect(similar.map((r) => r.ticketNumber)).toEqual(['REQ-2025-000001', 'REQ-2025-000002']);
    expect(similar[0].links).toEqual([{ label: 'Recon sheet', url: 'https://docs.google.com/recon' }]);
    expect(similar[0].solver).toBe(TEAM[0]);
  });
});
