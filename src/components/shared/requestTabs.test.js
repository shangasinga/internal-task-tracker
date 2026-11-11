import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ActivityTimeline from './ActivityTimeline';
import { formatTimestamp } from '../../utils/statusHelpers';
import { getRequestDueDate } from '../../utils/requestUtils';

const brokenStamp = { toDate: () => null };
const realStamp = { toDate: () => new Date('2026-11-11T12:00:00Z') };

const activity = [
  null,
  {
    id: 'created',
    type: 'request.created',
    notes: { seconds: 1, nanoseconds: 0 },
    user: { userEmail: 'member@example.com' },
    timestamp: brokenStamp,
  },
  {
    id: 'status',
    type: 'status_update',
    fromStatus: { status: 'scoping' },
    toStatus: 'solved',
    observation: { text: 'Checked the sheet' },
    estimated_closure_days: { days: 5 },
    fromPriority: { value: 'low' },
    toPriority: 'high',
    user: 'admin@example.com',
    timestamp: realStamp,
  },
  {
    id: { nested: true },
    type: 'comment',
    notes: { body: 'Leave this off the requester email.' },
    timestamp: { toDate() { throw new Error('bad timestamp'); } },
  },
];

describe('request notes, messages, and activity', () => {
  it('renders activity when notes and timestamps are not plain text', () => {
    const html = renderToStaticMarkup(createElement(ActivityTimeline, { items: activity }));
    expect(html).toContain('Checked the sheet');
    expect(html).toContain('Leave this off the requester email.');
    expect(html).toContain('This update could not be shown.');
    expect(html).not.toContain('[object Object]');
  });

  it('turns a broken timestamp into empty text', () => {
    expect(formatTimestamp(brokenStamp)).toBe('');
    expect(formatTimestamp({ toDate() { throw new Error('bad'); } })).toBe('');
    expect(formatTimestamp(realStamp)).toContain('2026');
    expect(typeof formatTimestamp({ seconds: 1, nanoseconds: 0 })).toBe('string');
  });

  it('reads a due date from a timestamp without returning the timestamp object', () => {
    const day = getRequestDueDate({
      dueDate: { toDate: () => new Date('2026-11-17T08:00:00.000Z') },
    });
    expect(day).toBe('2026-11-17');
    expect(getRequestDueDate({ dueDate: brokenStamp })).toBeNull();
    expect(getRequestDueDate({ estimated_closure_date: { seconds: 1 } })).toBeNull();
  });
});
