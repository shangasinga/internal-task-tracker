import { describe, expect, it } from 'vitest';
import { normalizeIntakeDoc } from './taskAdapter';

describe('canonical request mapping', () => {
  it('maps form-ingestion fields onto the fields the existing UI reads', () => {
    const row = normalizeIntakeDoc(
      'REQ-2026-000001',
      {
        ticketNumber: 'REQ-2026-000001',
        requestType: 'Workflow improvement',
        systems: ['Tracker', 'Sheets'],
        description: 'Add a weekly report for finance.',
        department: 'Operations',
        countries: ['Nigeria'],
        requesterEmail: 'requester@example.com',
        assignment: {
          userEmail: 'member@example.com',
          assignedBy: 'singa.shanga@sunking.com',
          reason: 'Please finish the finance extract.',
        },
        assignee_notes: 'Please finish the finance extract.',
        assigned_by: 'singa.shanga@sunking.com',
        id: 42,
        priority: 'high',
        status: 'scoping',
        submittedAt: '2026-11-03T08:00:00.000Z',
        slaDueAt: '2026-11-17T08:00:00.000Z',
      },
      'requests'
    );

    expect(row._sourceCollection).toBe('requests');
    expect(row.row_id).toBe('REQ-2026-000001');
    expect(row.title).toBe('Add a weekly report for finance.');
    expect(row.improvement_description).toBe('Add a weekly report for finance.');
    expect(row.type).toBe('Workflow improvement');
    expect(row.improvement_type).toBe('Workflow improvement');
    expect(row.systemsInvolved).toEqual(['Tracker', 'Sheets']);
    expect(row.department).toBe('Operations');
    expect(row.requestor).toBe('requester@example.com');
    expect(row.id).toBe('REQ-2026-000001');
    expect(row.assigned_to).toBe('member@example.com');
    expect(row.assignee_notes).toBe('Please finish the finance extract.');
    expect(row.assigned_by).toBe('singa.shanga@sunking.com');
    expect(row.status).toBe('scoping');
    expect(row.createdAt).toBeInstanceOf(Date);
    expect(row.dueDate).toBeInstanceOf(Date);
  });

  it('links review flags and keeps a list-shaped description as text', () => {
    const row = normalizeIntakeDoc('REQ-2026-000002', {
      description: ['Line one', 'Line two'],
      flags: { needsClarification: true, needsRework: false },
      needsReviewReason: 'Time requirement was missing.',
      systems: [{ name: 'Tracker' }, 'Sheets'],
    });
    expect(row.improvement_description).toBe('Line one, Line two');
    expect(row.needsClarification).toBe(true);
    expect(row.needsRework).toBe(false);
    expect(row.flagReason).toBe('Time requirement was missing.');
    expect(row.systemsInvolved).toEqual(['Tracker', 'Sheets']);
    expect(typeof row.systems_involved).toBe('string');
  });

  it('keeps a saved category and treats Other as unset', () => {
    const saved = normalizeIntakeDoc('REQ-2026-000003', {
      description: 'Finance extract',
      categoryTag: 'finance-ops',
      categoryName: 'Finance Ops',
    });
    expect(saved.categoryTag).toBe('finance-ops');
    expect(saved.categoryName).toBe('Finance Ops');

    const other = normalizeIntakeDoc('REQ-2026-000004', {
      description: 'Unsorted',
      categoryTag: 'other',
      categoryName: 'Other',
    });
    expect(other.categoryTag).toBe('');
  });

  it('ignores a timestamp whose toDate does not return a date', () => {
    const row = normalizeIntakeDoc('REQ-2026-000005', {
      description: 'Broken stamp',
      submittedAt: { toDate: () => null },
    });
    expect(row.createdAt).toBeNull();
  });
});
