import { describe, expect, it } from 'vitest';
import { buildStatusZapierPayload } from '../lib/zapier';
import { normalizeIntakeDoc } from '../lib/taskAdapter';
import { closureDaysValue, intakeCollectionName, preferCanonicalIntake, requestDocumentId, slaFieldsFromDays } from './requestUtils';

describe('request lifecycle', () => {
  it('keeps the Firestore id when the document also stores a numeric id', () => {
    const row = normalizeIntakeDoc(
      'REQ-2026-000004',
      {
        id: 4,
        ticketNumber: 'REQ-2026-000004',
        description: 'Route the weekly file.',
        status: 'scoping',
        assignee_notes: 'BMS, set the days once you pick this up.',
        assigned_to: 'bms.scripts@sunking.com',
        assigned_by: 'singa.shanga@sunking.com',
      },
      'requests'
    );

    expect(requestDocumentId(row)).toBe('REQ-2026-000004');
    expect(row.assignee_notes).toContain('set the days');
    expect(row.assigned_to).toBe('bms.scripts@sunking.com');
  });

  it('accepts a days value of 1 to 90 and rejects anything else', () => {
    expect(closureDaysValue('14')).toBe(14);
    expect(closureDaysValue(7)).toBe(7);
    expect(closureDaysValue('0')).toBeNull();
    expect(closureDaysValue('91')).toBeNull();
    expect(closureDaysValue({ days: 5 })).toBeNull();
  });

  it('builds a status payload when the description is not plain text', () => {
    const payload = buildStatusZapierPayload({
      row: {
        id: 'REQ-2026-000004',
        improvement_description: ['Weekly file', 'Finance'],
        assigned_to: { userEmail: 'bms.scripts@sunking.com' },
      },
      status: 'wip',
      priority: 'medium',
      estimatedClosureDays: 10,
      estimatedClosureDate: '2026-11-13',
      currentUserEmail: 'bms.scripts@sunking.com',
    });

    expect(payload.title.indexOf('Weekly')).toBe(0);
    expect(payload.estimated_closure_days).toBe('10');
    expect(payload.event).toBe('task_status_changed');
  });

  it('sends Solved on the same event and fields as WIP and Deferred', () => {
    const base = { row: { id: 'REQ-2026-000004', improvement_description: 'Weekly file' }, priority: 'medium', estimatedClosureDays: 10 };
    const solved = buildStatusZapierPayload({ ...base, status: 'solved', fromStatus: 'WIP', observation: 'Done' });
    const wip = buildStatusZapierPayload({ ...base, status: 'wip', fromStatus: 'Scoping' });
    expect(solved.event).toBe('task_status_changed');
    expect(solved.to_status).toBe('solved');
    expect(solved.status).toBe('solved');
    expect(solved.request_status).toBe('solved');
    expect(Object.keys(solved).sort()).toEqual(Object.keys(wip).sort());
  });
});

describe('SLA due date from the days the team enters', () => {
  const now = Date.parse('2026-11-11T12:00:00.000Z');

  it('sets slaDueAt and clears the missing-days review flag', () => {
    const fields = slaFieldsFromDays(
      { flagReason: 'Time requirement (days) is required', needsClarification: true },
      '10',
      now
    );
    expect(fields.slaDueAt.toISOString()).toBe('2026-11-21T12:00:00.000Z');
    expect(fields.timeRequirementDays).toBe(10);
    expect(fields.needsReview).toBe(false);
    expect(fields.flags).toEqual({ needsClarification: false, needsRework: false });
  });

  it('keeps a flag someone raised for another reason', () => {
    const fields = slaFieldsFromDays({ flagReason: 'Requester must confirm the sheet' }, 5, now);
    expect(fields.slaDueAt).toBeInstanceOf(Date);
    expect(fields.needsReview).toBeUndefined();
    expect(fields.flags).toBeUndefined();
  });

  it('writes nothing when the days are missing or out of range', () => {
    expect(slaFieldsFromDays({}, '', now)).toEqual({});
    expect(slaFieldsFromDays({}, 120, now)).toEqual({});
  });
});

describe('shared ticket document', () => {
  it('keeps REQ tickets on requests when a list row was tagged tasks', () => {
    expect(intakeCollectionName({ id: 'REQ-2026-000001', _sourceCollection: 'tasks' })).toBe('requests');
    expect(intakeCollectionName({ id: 'legacy-1', _sourceCollection: 'tasks' })).toBe('tasks');
  });

  it('keeps the requests copy when the same id also exists under tasks', () => {
    const requestsRow = {
      id: 'REQ-2026-000001',
      _sourceCollection: 'requests',
      assigned_to: '',
      updatedAt: new Date('2026-11-01T00:00:00.000Z'),
    };
    const tasksRow = {
      id: 'REQ-2026-000001',
      _sourceCollection: 'tasks',
      assigned_to: 'bms.scripts@sunking.com',
      assignee_notes: 'Please take this.',
      updatedAt: new Date('2026-11-03T00:00:00.000Z'),
    };

    const row = preferCanonicalIntake(requestsRow, tasksRow);
    expect(row._sourceCollection).toBe('requests');
    expect(row.assigned_to).toBe('bms.scripts@sunking.com');
    expect(row.assignee_notes).toBe('Please take this.');
  });
});
