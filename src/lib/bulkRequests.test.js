import { beforeEach, describe, expect, it, vi } from 'vitest';

const calls = vi.hoisted(() => ({ assign: [], status: [], category: [] }));

vi.mock('./taskService', () => ({
  assignIntakeTask: async (input) => {
    if (input.row.id === 'boom') throw new Error('Permission denied');
    calls.assign.push(input);
  },
  updateIntakeTaskStatus: async (input) => calls.status.push(input),
  saveRequestCategory: async (input) => calls.category.push(input),
}));

const { bulkAssign, bulkCategory, bulkStatus, bulkStatusNeedsReason, bulkSummary } = await import('./bulkRequests');

const rows = [
  { id: 'a', ticketNumber: 'REQ-1', status: 'Scoping', priority: 'high', assigned_to: 'amy@sunking.com', categoryTag: 'sales', categoryName: 'Sales', observation: 'old note' },
  { id: 'b', ticketNumber: 'REQ-2', status: 'WIP', priority: 'low', assigned_to: 'bob@sunking.com', categoryTag: '', observation: '' },
];

describe('bulk request updates', () => {
  beforeEach(() => {
    calls.assign = [];
    calls.status = [];
    calls.category = [];
  });

  it('assigns each request, keeps its category, and skips ones already owned', async () => {
    const result = await bulkAssign([...rows, { id: 'boom', ticketNumber: 'REQ-3' }], { assignedTo: 'Bob@sunking.com', actor: 'lead@sunking.com' });
    expect(calls.assign).toHaveLength(1);
    expect(calls.assign[0]).toMatchObject({ assignedTo: 'bob@sunking.com', categoryTag: 'sales', categoryName: 'Sales', assignedBy: 'lead@sunking.com' });
    expect(result.updated).toEqual(['REQ-1']);
    expect(result.skipped).toEqual(['REQ-2']);
    expect(result.failed).toEqual([{ ticket: 'REQ-3', message: 'Permission denied' }]);
    expect(bulkSummary(result)).toBe('Updated 1 request. 1 already matched. 1 failed: REQ-3 (Permission denied).');
  });

  it('changes status with each request’s own priority and keeps old observations when no reason is given', async () => {
    const result = await bulkStatus(rows, { status: 'wip', days: 5, actor: 'lead@sunking.com', now: new Date('2026-12-02T10:00:00Z') });
    expect(result.skipped).toEqual(['REQ-2']);
    expect(calls.status).toHaveLength(1);
    expect(calls.status[0]).toMatchObject({
      status: 'wip',
      priority: 'high',
      estimatedClosureDays: '5',
      estimatedClosureDate: '2026-12-07',
      observation: 'old note',
    });
  });

  it('asks for a reason when pausing or reopening', () => {
    expect(bulkStatusNeedsReason(rows, 'on_hold')).toBe(true);
    expect(bulkStatusNeedsReason(rows, 'wip')).toBe(false);
    expect(bulkStatusNeedsReason([{ status: 'Solved' }], 'wip')).toBe(true);
    expect(bulkStatusNeedsReason([{ status: 'Solved' }], 'scoping')).toBe(false);
  });

  it('sets the category only where it differs', async () => {
    const result = await bulkCategory(rows, { categoryTag: 'sales', categoryName: 'Sales', actor: 'lead@sunking.com' });
    expect(result.skipped).toEqual(['REQ-1']);
    expect(calls.category.map((c) => c.row.id)).toEqual(['b']);
  });
});
