import { describe, expect, it, vi } from 'vitest';

vi.mock('../../../firebaseConfig', () => ({ db: {}, auth: {}, analytics: null }));

const { filterRowsLocally, monthRange } = await import('./requestList');
const { currentMonth, monthLabel } = await import('../../utils/dateUtils');

describe('monthRange', () => {
  it('covers the whole month in local time, ending at the next month', () => {
    const { start, end } = monthRange('2026-02');
    expect([start.getFullYear(), start.getMonth(), start.getDate(), start.getHours()]).toEqual([2026, 1, 1, 0]);
    expect([end.getFullYear(), end.getMonth(), end.getDate()]).toEqual([2026, 2, 1]);
    expect(monthRange('2026-12').end.getFullYear()).toBe(2027);
  });

  it('covers a whole year when only the year is given', () => {
    const { start, end } = monthRange('2025');
    expect([start.getFullYear(), start.getMonth(), start.getDate()]).toEqual([2025, 0, 1]);
    expect([end.getFullYear(), end.getMonth(), end.getDate()]).toEqual([2026, 0, 1]);
    expect(monthLabel('2025')).toBe('2025');
  });

  it('ignores anything that is not a month', () => {
    expect(monthRange('')).toBeNull();
    expect(monthRange('2026-13')).toBeNull();
    expect(monthRange('November')).toBeNull();
  });
});

describe('browser fallback with a month and sort', () => {
  const rows = [
    { id: 'a', status: 'Scoping', submittedAt: new Date(2026, 9, 31, 23, 30) },
    { id: 'b', status: 'Scoping', submittedAt: new Date(2026, 10, 1, 0, 0) },
    { id: 'c', status: 'Solved', createdAt: new Date(2026, 10, 15) },
    { id: 'd', status: 'Scoping', submittedAt: new Date(2026, 11, 1) },
  ];

  it('keeps only requests created in that month, newest first by default', () => {
    expect(filterRowsLocally(rows, { month: '2026-11' }).map((r) => r.id)).toEqual(['c', 'b']);
  });

  it('sorts oldest first when asked', () => {
    expect(filterRowsLocally(rows, { sort: 'asc' }).map((r) => r.id)).toEqual(['a', 'b', 'c', 'd']);
  });
});

describe('month labels', () => {
  it('formats the picker value and the current month', () => {
    expect(monthLabel('2026-11')).toMatch(/2026/);
    expect(monthLabel('bad')).toBe('');
    expect(currentMonth(new Date(2026, 0, 5))).toBe('2026-01');
  });
});
