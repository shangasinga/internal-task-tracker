import { describe, expect, it } from 'vitest';
import { buildBreakdown, departmentsOf, marketsOf, UNSPECIFIED } from './breakdown';

const DOCS = [
  { status: 'solved', countries: ['Kenya', 'Nigeria'], department: 'Finance' },
  { status: 'In Progress', countries: ['kenya '], department: 'finance' },
  { status: 'on_hold', countries: 'Uganda, Benin', department: 'HR' },
  { request_status: 'Deferred', country: 'Kenya', departments: ['Sales', 'Data'] },
  { status: 'scoping' },
];

describe('market and department names', () => {
  it('cleans spelling, case, legacy text lists, and aliases', () => {
    expect(marketsOf({ countries: ['kenya ', 'KENYA', 'Nigeria'] })).toEqual(['Kenya', 'Nigeria']);
    expect(marketsOf({ countries: 'Uganda; benin' })).toEqual(['Uganda', 'Benin Republic']);
    expect(marketsOf({ country: 'Kenya' })).toEqual(['Kenya']);
    expect(marketsOf({ countries: ['Atlantis'] })).toEqual(['Atlantis']);
    expect(departmentsOf({ department: 'hr' })).toEqual(['Human Resources']);
    expect(departmentsOf({ department: '' })).toEqual([]);
  });
});

describe('buildBreakdown', () => {
  it('counts a request once in every market it lists, by status', () => {
    const markets = buildBreakdown(DOCS, marketsOf);
    expect(markets.total).toBe(5);
    expect(markets.multiValue).toBe(2);
    expect(markets.unspecified).toBe(1);

    const kenya = markets.rows.find((r) => r.label === 'Kenya');
    expect(kenya).toMatchObject({ total: 3, solved: 1, wip: 1, deferred: 1, scoping: 0, on_hold: 0 });
    expect(markets.rows[0].label).toBe('Kenya');
    expect(markets.rows.find((r) => r.label === 'Benin Republic')).toMatchObject({ total: 1, on_hold: 1 });
    expect(markets.rows.find((r) => r.label === UNSPECIFIED)).toMatchObject({ total: 1, scoping: 1 });
  });

  it('gives each row a total equal to the sum of its status columns', () => {
    for (const breakdown of [buildBreakdown(DOCS, marketsOf), buildBreakdown(DOCS, departmentsOf)]) {
      for (const row of breakdown.rows) {
        const { label: _label, total, ...statuses } = row;
        expect(Object.values(statuses).reduce((a, b) => a + b, 0)).toBe(total);
      }
    }
  });

  it('groups departments the same way', () => {
    const departments = buildBreakdown(DOCS, departmentsOf);
    expect(departments.rows.find((r) => r.label === 'Finance')).toMatchObject({ total: 2, solved: 1, wip: 1 });
    expect(departments.rows.find((r) => r.label === 'Human Resources')).toMatchObject({ total: 1 });
    expect(departments.multiValue).toBe(1);
    expect(departments.unspecified).toBe(1);
  });
});
