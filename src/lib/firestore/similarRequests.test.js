import { describe, expect, it, vi } from 'vitest';

vi.mock('../../../firebaseConfig', () => ({ db: {}, auth: {}, analytics: null }));

const { documentationLinks, rankSimilar, similarityWords } = await import('./similarRequests');

const row = {
  id: 'r1',
  title: 'Automate stock reconciliation report',
  type: 'System Improvement',
  systems_involved: 'NetSuite',
  description: 'Please automate the weekly reconciliation for Kenya warehouses',
};

describe('similarityWords', () => {
  it('puts title, type and systems first and drops filler words', () => {
    const words = similarityWords(row);
    expect(words.all.slice(0, 4)).toEqual(['automate', 'stock', 'reconciliation', 'report']);
    expect(words.all).toContain('netsuite');
    expect(words.all).not.toContain('please');
    expect(words.all).not.toContain('the');
    expect(words.primary.has('stock')).toBe(true);
    expect(words.primary.has('warehouses')).toBe(false);
    expect(words.all.length).toBeLessThanOrEqual(10);
  });
});

describe('rankSimilar', () => {
  const candidate = (id, keywords, solvedMillis = 0) => ({ id, keywords, solvedMillis, links: [] });

  it('ranks by shared words, title words counting double, and drops weak or self matches', () => {
    const ranked = rankSimilar(row, [
      candidate('r1', ['stock', 'report', 'automate']),
      candidate('weak', ['warehouses']),
      candidate('good', ['stock', 'reconciliation', 'netsuite']),
      candidate('ok', ['report'], 5),
      candidate('older-ok', ['report'], 1),
    ]);
    expect(ranked.map((r) => r.id)).toEqual(['good', 'ok', 'older-ok']);
    expect(ranked[0].matched).toEqual(['stock', 'reconciliation', 'netsuite']);
  });
});

describe('documentationLinks', () => {
  it('keeps only http(s) links, at most three', () => {
    const links = documentationLinks({
      zapier: { zapUrl: 'https://zapier.com/app/zap/1', zapName: 'Stock zap' },
      make: { scenarioUrl: 'javascript:alert(1)' },
      additionalTools: [
        { tool: 'other', customSoftwareName: 'Sheet', links: [{ label: 'Sheet', url: 'https://docs.google.com/x' }, { label: 'Doc', url: 'http://a.b' }, { label: 'More', url: 'https://c.d' }] },
      ],
    });
    expect(links).toEqual([
      { label: 'Stock zap', url: 'https://zapier.com/app/zap/1' },
      { label: 'Sheet', url: 'https://docs.google.com/x' },
      { label: 'Doc', url: 'http://a.b' },
    ]);
  });
});
