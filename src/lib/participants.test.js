import { describe, expect, it } from 'vitest';
import {
  MAX_PARTICIPANTS,
  normalizeParticipants,
  participantOptions,
  validateParticipants,
} from './participants';

const ELIGIBLE = ['ada@sunking.com', 'ben@sunking.com', 'cleo@sunking.com', 'dan@sunking.com', 'eve@sunking.com'];

describe('normalizeParticipants', () => {
  it('accepts arrays and comma-separated strings, trims and lowercases', () => {
    expect(normalizeParticipants(' Ada@sunking.com , BEN@sunking.com ')).toEqual([
      'ada@sunking.com',
      'ben@sunking.com',
    ]);
    expect(normalizeParticipants([' X@Sunking.COM ', '', null, 'x@sunking.com'])).toEqual([
      'x@sunking.com',
    ]);
  });

  it('returns an empty array for nothing', () => {
    expect(normalizeParticipants()).toEqual([]);
    expect(normalizeParticipants('')).toEqual([]);
  });
});

describe('validateParticipants', () => {
  it('accepts up to four eligible non-owner members', () => {
    const result = validateParticipants(ELIGIBLE.slice(1, 5), {
      ownerEmail: 'ada@sunking.com',
      eligibleEmails: ELIGIBLE,
    });
    expect(result.valid).toBe(true);
    expect(result.value).toHaveLength(4);
  });

  it('rejects more than four', () => {
    const result = validateParticipants(ELIGIBLE, {
      ownerEmail: 'owner@sunking.com',
      eligibleEmails: ELIGIBLE,
    });
    expect(result.valid).toBe(false);
    expect(result.error).toContain(String(MAX_PARTICIPANTS));
  });

  it('rejects the owner as a participant', () => {
    const result = validateParticipants(['ada@sunking.com'], {
      ownerEmail: 'ADA@sunking.com',
      eligibleEmails: ELIGIBLE,
    });
    expect(result.valid).toBe(false);
    expect(result.error).toContain('owner');
  });

  it('rejects people who are not active Administrators or Members', () => {
    const result = validateParticipants(['outsider@example.com'], {
      ownerEmail: 'owner@sunking.com',
      eligibleEmails: ELIGIBLE,
    });
    expect(result.valid).toBe(false);
  });

  it('rejects malformed emails', () => {
    const result = validateParticipants(['not-an-email'], {
      ownerEmail: 'owner@sunking.com',
      eligibleEmails: ['not-an-email'],
    });
    expect(result.valid).toBe(false);
  });

  it('allows an empty list (solo effort)', () => {
    expect(validateParticipants([], { ownerEmail: 'a@b.com', eligibleEmails: [] }).valid).toBe(true);
  });
});

describe('participantOptions', () => {
  const users = [
    { email: 'owner@sunking.com', displayName: 'Owner', role: 'admin', isActive: true },
    { email: 'ada@sunking.com', displayName: 'Ada', role: 'member', isActive: true },
    { email: 'view@sunking.com', displayName: 'Viewer', role: 'viewer', isActive: true },
    { email: 'off@sunking.com', displayName: 'Off', role: 'member', isActive: false },
    { email: 'ben@sunking.com', displayName: 'Ben', role: 'team_lead', isActive: true },
  ];

  it('offers only active admin/member users who are not the owner and not selected', () => {
    const options = participantOptions(users, {
      excludeEmail: 'owner@sunking.com',
      selected: ['ada@sunking.com'],
    });
    expect(options.map((o) => o.value)).toEqual(['ben@sunking.com']);
  });
});
