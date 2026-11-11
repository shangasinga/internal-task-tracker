import { describe, expect, it } from 'vitest';
import {
  remainingSessionMs,
  resolveSessionTimeoutHours,
  sessionTimeoutMs,
} from './sessionIdle';

const HOUR = 60 * 60 * 1000;

describe('session idle timeout', () => {
  it('uses 1 hour until security settings are saved', () => {
    expect(resolveSessionTimeoutHours(undefined)).toBe(1);
    expect(resolveSessionTimeoutHours({ sessionTimeoutHours: 24 })).toBe(1);
    expect(resolveSessionTimeoutHours({ sessionTimeoutHours: 8, sessionTimeoutConfigured: true })).toBe(8);
  });

  it('keeps the remaining time across a refresh', () => {
    const start = 1_000_000;
    const timeout = sessionTimeoutMs(1);
    expect(remainingSessionMs(start, start + 10 * 60 * 1000, timeout)).toBe(HOUR - 10 * 60 * 1000);
    expect(remainingSessionMs(start, start + HOUR, timeout)).toBe(0);
    expect(remainingSessionMs(0, start, timeout)).toBe(HOUR);
  });
});
