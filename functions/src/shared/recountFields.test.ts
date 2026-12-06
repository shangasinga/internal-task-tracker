import { describe, expect, it } from 'vitest';
import { INDEX_SOURCE_FIELDS } from './requestIndex';
import { requestIndexPatch } from './requestPatch';
import { departmentsOf, marketsOf } from './breakdown';

/** Runs `read` on a request and returns every top-level field it looked at. */
function fieldsRead(read: (data: Record<string, unknown>) => unknown): Set<string> {
  const seen = new Set<string>();
  const request: Record<string, unknown> = {
    ticketNumber: 'REQ-2026-000001',
    status: 'wip',
    description: 'Automate the weekly report',
    assignment: { userEmail: 'amy@sunking.com' },
  };
  const tracked = new Proxy(request, {
    get(target, key) {
      if (typeof key === 'string') seen.add(key);
      return target[key as string];
    },
  });
  read(tracked);
  return seen;
}

describe('the nightly pass loads every field it needs', () => {
  it('covers what the search/list fields and status token are built from', () => {
    const read = fieldsRead((data) => requestIndexPatch(data));
    const missing = [...read].filter((field) => !INDEX_SOURCE_FIELDS.includes(field));
    expect(missing).toEqual([]);
  });

  it('covers what the market and department reports read', () => {
    const read = fieldsRead((data) => [marketsOf(data), departmentsOf(data)]);
    const placeFields = ['status', 'request_status', 'countries', 'country', 'department', 'departments'];
    expect([...read].filter((field) => !placeFields.includes(field))).toEqual([]);
  });
});
