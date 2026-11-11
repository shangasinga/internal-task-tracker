import { describe, expect, it } from 'vitest';
import { resolveIntakeDays } from './intakeDays';
import { reminderPayload } from './reminderPayload';

describe('form ingestion days', () => {
  it('does not flag a form that has no time-requirement question', () => {
    expect(resolveIntakeDays('')).toEqual({ days: null, daysError: null });
    expect(resolveIntakeDays(undefined)).toEqual({ days: null, daysError: null });
  });

  it('keeps valid days and flags an invalid value', () => {
    expect(resolveIntakeDays('10')).toEqual({ days: 10, daysError: null });
    expect(resolveIntakeDays('120').daysError).toMatch(/1 through 90/);
    expect(resolveIntakeDays('soon').days).toBeNull();
  });
});

describe('SLA reminder payload', () => {
  it('carries the people and dates a reminder email needs', () => {
    const payload = reminderPayload(
      'REQ-2026-000014',
      {
        ticketNumber: 'REQ-2026-000014',
        description: 'Add a weekly report for finance.',
        status: 'wip',
        priority: 'medium',
        requesterEmail: 'requester@sunking.com',
        assignment: { userEmail: 'member@sunking.com' },
        slaDueAt: { toDate: () => new Date('2026-11-21T12:00:00.000Z') },
      },
      'due_soon',
      'sla.due_soon'
    );
    expect(payload).toMatchObject({
      event: 'sla.due_soon',
      reminder: 'due_soon',
      ticketNumber: 'REQ-2026-000014',
      requesterEmail: 'requester@sunking.com',
      assigneeEmail: 'member@sunking.com',
      slaDueAt: '2026-11-21T12:00:00.000Z',
      status: 'wip',
    });
    expect(Object.values(payload).every((value) => typeof value === 'string')).toBe(true);
  });
});
