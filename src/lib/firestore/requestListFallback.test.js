import { describe, expect, it, vi } from 'vitest';

vi.mock('../../../firebaseConfig', () => ({ db: {} }));

const { isMissingIndex } = await import('./requestList');

describe('browser fallback for the request list', () => {
  it('runs only while a composite index is missing or building', () => {
    expect(isMissingIndex({ code: 'failed-precondition', message: 'The query requires an index.' })).toBe(true);
    expect(isMissingIndex({ code: 'failed-precondition', message: 'That index is currently building.' })).toBe(true);
  });

  it('does not download every request on other errors that mention an index', () => {
    expect(isMissingIndex({ code: 'permission-denied', message: 'Missing permissions to read index' })).toBe(false);
    expect(isMissingIndex({ code: 'unavailable', message: 'index backend unavailable' })).toBe(false);
    expect(isMissingIndex({ code: 'failed-precondition', message: 'Transaction conflict' })).toBe(false);
    expect(isMissingIndex(null)).toBe(false);
  });
});
