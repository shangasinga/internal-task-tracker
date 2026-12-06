import { describe, expect, it, vi } from 'vitest';

vi.mock('firebase-functions/v2/scheduler', () => ({ onSchedule: () => () => undefined }));
vi.mock('./admin', () => ({ getDb: () => ({}), admin: { firestore: {} } }));

const { reminderKind } = await import('../slaJobs');

const HOUR = 60 * 60 * 1000;
const now = Date.UTC(2026, 11, 6, 12);

describe('SLA reminder window', () => {
  it('sends due-soon within 24 hours and nothing further out', () => {
    expect(reminderKind(now + 2 * HOUR, now)).toBe('due_soon');
    expect(reminderKind(now + 24 * HOUR, now)).toBe('due_soon');
    expect(reminderKind(now + 25 * HOUR, now)).toBe('');
  });

  it('sends due once overdue, up to a day late, then stops reading it', () => {
    expect(reminderKind(now, now)).toBe('due');
    expect(reminderKind(now - 23 * HOUR, now)).toBe('due');
    expect(reminderKind(now - 25 * HOUR, now)).toBe('');
  });

  it('ignores a missing due date', () => {
    expect(reminderKind(0, now)).toBe('');
    expect(reminderKind(Number.NaN, now)).toBe('');
  });
});
