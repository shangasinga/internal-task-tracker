import { describe, expect, it } from 'vitest';
import { STATUS_TOKEN_PATTERN, newStatusToken, ownerFirstName, publicStatus } from './publicStatus';
import { requestIndexFields } from './requestIndex';
import { requestIndexPatch } from './requestPatch';

const stamp = (iso: string) => ({ toDate: () => new Date(iso) });

describe('status tokens', () => {
  it('are 32 random hex characters', () => {
    const a = newStatusToken();
    expect(a).toMatch(STATUS_TOKEN_PATTERN);
    expect(newStatusToken()).not.toBe(a);
  });

  it('are added once, alongside the index fields, and then left alone', () => {
    const data: Record<string, unknown> = { ticketNumber: 'REQ-2026-000001', title: 'Stock report', status: 'wip' };
    const first = requestIndexPatch(data);
    expect(first?.statusToken).toMatch(STATUS_TOKEN_PATTERN);
    expect(first?.statusKey).toBe('wip');

    const indexed = { ...data, ...first };
    expect(requestIndexPatch(indexed)).toBeNull();

    const tokenOnly = requestIndexPatch({ ...data, ...requestIndexFields(data) });
    expect(Object.keys(tokenOnly || {})).toEqual(['statusToken']);
  });
});

describe('public status', () => {
  const data = {
    ticketNumber: 'REQ-2026-000014',
    title: 'Automate the stock report',
    status: 'WIP',
    submittedAt: stamp('2026-11-02T08:00:00Z'),
    updated_at: stamp('2026-11-20T10:00:00Z'),
    slaDueAt: stamp('2026-12-05T00:00:00Z'),
    assigned_to: 'amy.otieno@sunking.com',
    observation: 'internal note',
    requesterEmail: 'someone@example.com',
    implementationDocumentation: { zapier: { zapUrl: 'https://zapier.com/secret' } },
  };

  it('shows only safe fields, with the owner as a first name', () => {
    const view = publicStatus(data);
    expect(view).toEqual({
      ticketNumber: 'REQ-2026-000014',
      title: 'Automate the stock report',
      status: 'wip',
      statusLabel: 'In progress',
      submittedAt: '2026-11-02T08:00:00.000Z',
      updatedAt: '2026-11-20T10:00:00.000Z',
      expectedBy: '2026-12-05T00:00:00.000Z',
      solvedAt: null,
      owner: 'Amy',
    });
    expect(JSON.stringify(view)).not.toMatch(/internal|example\.com|zapier|sunking/);
  });

  it('drops the expected date once a request is paused or solved', () => {
    expect(publicStatus({ ...data, status: 'On Hold' }).expectedBy).toBeNull();
    const solved = publicStatus({ ...data, status: 'Solved', solvedAt: stamp('2026-11-25T09:00:00Z') });
    expect(solved.expectedBy).toBeNull();
    expect(solved.solvedAt).toBe('2026-11-25T09:00:00.000Z');
  });

  it('never shows anything that is not a name', () => {
    expect(ownerFirstName('unassigned')).toBeNull();
    expect(ownerFirstName('')).toBeNull();
    expect(ownerFirstName('j_doe@x.com')).toBe('J');
  });
});
