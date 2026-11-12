import { describe, expect, it } from 'vitest';
import { buildSearchKeywords, indexChanged, requestIndexFields } from './requestIndex';
import { searchTerms } from '../../../src/lib/searchTerms';

const REQUEST = {
  ticketNumber: 'REQ-2026-000014',
  status: 'In Progress',
  priority: 'High',
  requestType: 'System New Improvement',
  systems: ['Salesforce', 'NetSuite'],
  description: 'Automate the weekly stock reconciliation report for Kenya warehouses',
  department: 'Finance',
  countries: ['Kenya', 'Nigeria'],
  requesterEmail: 'Requester@Example.com',
  assignment: { userEmail: 'Amy.Otieno@sunking.com' },
  categoryName: 'Finance reporting',
  categoryTag: 'finance-reporting',
};

describe('request index fields', () => {
  it('normalises status, priority, assignee, and classification', () => {
    const fields = requestIndexFields(REQUEST);
    expect(fields.statusKey).toBe('wip');
    expect(fields.priorityKey).toBe('high');
    expect(fields.assigneeKey).toBe('amy.otieno@sunking.com');
    expect(fields.classKey).toBe('task');
    expect(requestIndexFields({ timeRequirementDays: 45 }).classKey).toBe('project');
    expect(requestIndexFields({ status: 'Done', assigned_to: 'unassigned' })).toMatchObject({
      statusKey: 'solved',
      assigneeKey: 'unassigned',
      priorityKey: 'medium',
    });
  });

  it('stores words and prefixes for ticket, people, systems, and description', () => {
    const words = buildSearchKeywords(REQUEST);
    for (const word of ['req-2026-000014', '14', 'amy.otieno@sunking.com', 'salesforce', 'sales', 'reconciliation', 'kenya', 'finance-reporting'.split('-')[0]]) {
      expect(words).toContain(word);
    }
    expect(words).not.toContain('the');
    expect(words.length).toBeLessThanOrEqual(500);
    expect([...words].sort()).toEqual(words);
  });

  it('only reports a change when a derived field differs', () => {
    const fields = requestIndexFields(REQUEST);
    expect(indexChanged({ ...REQUEST, ...fields }, fields)).toBe(false);
    expect(indexChanged({ ...REQUEST, ...fields, statusKey: 'scoping' }, fields)).toBe(true);
    expect(indexChanged(REQUEST, fields)).toBe(true);
  });
});

describe('browser search terms match the stored words', () => {
  const stored = new Set(buildSearchKeywords(REQUEST));
  const queries = [
    'REQ-2026-000014',
    'req2026000014',
    '14',
    'amy.otieno@sunking.com',
    'salesf',
    'stock reconciliation',
    'Kenya warehouses',
  ];
  for (const q of queries) {
    it(`finds "${q}"`, () => {
      const terms = searchTerms(q);
      expect(terms.length).toBeGreaterThan(0);
      for (const term of terms) expect(stored.has(term)).toBe(true);
    });
  }
});
