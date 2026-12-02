import { describe, expect, it, vi } from 'vitest';

vi.mock('../../../firebaseConfig', () => ({ db: {}, auth: {}, analytics: null }));

const { listConstraints } = await import('./requestList');

function constraintOf(filters) {
  return listConstraints(filters).map((constraint) => ({
    field: constraint._field?.canonicalString?.() || '',
    op: constraint._op,
    value: constraint._value,
  }));
}

describe('listConstraints status', () => {
  it('asks Firestore for statusKey on scoping, WIP, on hold, and solved', () => {
    expect(constraintOf({ status: 'scoping' })).toEqual([{ field: 'statusKey', op: '==', value: 'scoping' }]);
    expect(constraintOf({ status: 'wip' })).toEqual([{ field: 'statusKey', op: '==', value: 'wip' }]);
    expect(constraintOf({ status: 'on_hold' })).toEqual([{ field: 'statusKey', op: '==', value: 'on_hold' }]);
    expect(constraintOf({ status: 'solved' })).toEqual([{ field: 'statusKey', op: '==', value: 'solved' }]);
  });

  it('adds no status constraint when the filter is cleared', () => {
    expect(constraintOf({ status: '' })).toEqual([]);
  });

  it('keeps status beside the queue and the sort field Firestore already indexes', () => {
    const fields = constraintOf({ view: 'mine', me: 'a@b.com', status: 'wip', sort: 'desc' }).map((item) => item.field);
    expect(fields).toEqual(['assigneeKey', 'statusKey']);
  });
});
