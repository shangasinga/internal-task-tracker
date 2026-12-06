import { describe, expect, it } from 'vitest';
import { groupByUrgency, urgencyOf } from './myWorkGroups';

const now = new Date(2026, 11, 2, 10);

describe('My Work urgency groups', () => {
  it('sorts each request by status first, then by its due day', () => {
    expect(urgencyOf({ status: 'WIP', estimated_closure_date: '2026-12-01' }, now)).toBe('overdue');
    expect(urgencyOf({ status: 'WIP', estimated_closure_date: '2026-12-02' }, now)).toBe('week');
    expect(urgencyOf({ status: 'Scoping', estimated_closure_date: '2026-12-08' }, now)).toBe('week');
    expect(urgencyOf({ status: 'Scoping', estimated_closure_date: '2026-12-09' }, now)).toBe('later');
    expect(urgencyOf({ status: 'Scoping' }, now)).toBe('none');
    expect(urgencyOf({ status: 'On Hold', estimated_closure_date: '2026-11-01' }, now)).toBe('paused');
    expect(urgencyOf({ status: 'Solved', estimated_closure_date: '2026-11-01' }, now)).toBe('done');
  });

  it('returns groups in order, skips empty ones and puts the soonest due date first', () => {
    const rows = [
      { id: 'a', status: 'Solved' },
      { id: 'b', status: 'WIP', estimated_closure_date: '2026-11-30' },
      { id: 'c', status: 'WIP' },
      { id: 'd', status: 'WIP', estimated_closure_date: '2026-11-15' },
    ];
    expect(groupByUrgency(rows, now).map((g) => [g.id, g.rows.map((r) => r.id)])).toEqual([
      ['overdue', ['d', 'b']],
      ['none', ['c']],
      ['done', ['a']],
    ]);
  });
});
