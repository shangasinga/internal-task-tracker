import { describe, expect, it } from 'vitest';
import { vi } from 'vitest';
import { TOPIC_IGNORED, buildSearchKeywords, buildTopicWords, indexChanged, requestIndexFields } from './requestIndex';
import { searchTerms } from '../../../src/lib/searchTerms';

vi.mock('../../../firebaseConfig', () => ({ db: {} }));
const { IGNORED, similarityWords } = await import('../../../src/lib/firestore/similarRequests');

const REQUEST = {
  ticketNumber: 'REQ-2026-000014',
  status: 'In Progress',
  priority: 'High',
  requestType: 'System New Improvement',
  systems: ['Salesforce', 'NetSuite'],
  description: 'Automate the weekly stock reconciliation report for Kenya warehouses',
  department: 'Finance',
  countries: ['Kenya', 'Nigeria'],
  requesterEmail: 'Jane.Wanjiru@sunking.com',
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

  it('stores request ID, requester, systems and department with prefixes', () => {
    const words = buildSearchKeywords(REQUEST);
    for (const word of ['req-2026-000014', '14', 'jane.wanjiru@sunking.com', 'jane', 'wanj', 'wanjiru',
      'amy.otieno@sunking.com', 'salesforce', 'sales', 'netsuite', 'net', 'finance', 'fin']) {
      expect(words).toContain(word);
    }
    expect([...words].sort()).toEqual(words);
  });

  it('leaves description, title, country and category words out of search', () => {
    const words = buildSearchKeywords(REQUEST);
    for (const word of ['reconciliation', 'warehouses', 'kenya', 'nigeria', 'reporting', 'improvement']) {
      expect(words).not.toContain(word);
    }
  });

  it('stays far below the Firestore index-entry limit even for a long request', () => {
    const long = {
      ...REQUEST,
      systems: Array.from({ length: 60 }, (_, i) => `system${i}longname`),
      description: 'word '.repeat(5000),
    };
    expect(buildSearchKeywords(long).length).toBeLessThanOrEqual(100);
    expect(buildTopicWords(long).length).toBeLessThanOrEqual(40);
    // 32 composite indexes include searchKeywords; Firestore allows 40,000 entries per document.
    expect(buildSearchKeywords(long).length * 32).toBeLessThan(40000 / 10);
  });

  it('keeps whole topic words for similar requests', () => {
    const topics = buildTopicWords(REQUEST);
    for (const word of ['reconciliation', 'warehouses', 'salesforce', 'netsuite', 'stock']) {
      expect(topics).toContain(word);
    }
    expect(topics).not.toContain('the');
    expect(topics).not.toContain('sales');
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
    'jane',
    'Jane.Wanjiru@sunking.com',
    'finance netsuite',
  ];
  for (const q of queries) {
    it(`finds "${q}"`, () => {
      const terms = searchTerms(q);
      expect(terms.length).toBeGreaterThan(0);
      for (const term of terms) expect(stored.has(term)).toBe(true);
    });
  }
});

describe('similar requests read the stored topic words', () => {
  it('uses the same ignored words in the browser and the backend', () => {
    expect([...IGNORED].sort()).toEqual([...TOPIC_IGNORED].sort());
  });

  it('finds the browser query words among the stored topic words', () => {
    const stored = new Set(buildTopicWords(REQUEST));
    for (const word of similarityWords(REQUEST).all) expect(stored.has(word)).toBe(true);
  });
});
