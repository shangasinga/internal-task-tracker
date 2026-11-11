import { describe, expect, it } from 'vitest';
import { parseLoggedHours } from './requestCollaboration';

describe('parseLoggedHours', () => {
  it('accepts a positive amount up to 24 hours', () => {
    expect(parseLoggedHours('1.5')).toBe(1.5);
    expect(parseLoggedHours(8)).toBe(8);
    expect(parseLoggedHours('24')).toBe(24);
  });

  it('rejects empty, zero, and oversized values', () => {
    expect(parseLoggedHours('')).toBeNull();
    expect(parseLoggedHours(0)).toBeNull();
    expect(parseLoggedHours(25)).toBeNull();
    expect(parseLoggedHours('abc')).toBeNull();
  });
});
