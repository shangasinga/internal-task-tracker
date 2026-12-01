/**
 * Request counts per market and per department, by status.
 * Canonical names mirror COUNTRIES and DEPARTMENTS in src/constants/catalog.js.
 */
import { STATUS_KEYS, statusKeyOf, StatusKey } from './requestIndex';

export const UNSPECIFIED = 'Unspecified';

const MARKETS = [
  'Kenya', 'Uganda', 'Tanzania', 'Nigeria', 'Myanmar', 'India', 'Zambia', 'Mozambique', 'Togo',
  'Cameroon', 'Malawi', 'South Africa', 'Benin Republic', 'Madagascar', 'All of Africa',
  'All Markets (Global)', 'Other',
];

const DEPARTMENTS = [
  'Finance', 'Operations', 'Customer Service', 'Training', 'Sales', 'Risk', 'Data',
  'Program Managers', 'Human Resources', 'GAT', 'Marketing', 'Clean Cook', 'ALL', 'Other',
];

const MARKET_ALIASES: Record<string, string> = {
  benin: 'Benin Republic',
  'all markets': 'All Markets (Global)',
  global: 'All Markets (Global)',
  africa: 'All of Africa',
};

const DEPARTMENT_ALIASES: Record<string, string> = {
  hr: 'Human Resources',
  cs: 'Customer Service',
  'customer support': 'Customer Service',
  'program manager': 'Program Managers',
  all: 'ALL',
};

export interface BreakdownRow extends Record<StatusKey, number> {
  label: string;
  total: number;
}

export interface Breakdown {
  /** Distinct requests. Row totals can add up to more when a request lists several values. */
  total: number;
  multiValue: number;
  unspecified: number;
  rows: BreakdownRow[];
}

function canonicalLookup(names: string[], aliases: Record<string, string>) {
  const byKey = new Map(names.map((name) => [name.toLowerCase(), name]));
  return (raw: string): string => {
    const key = raw.trim().replace(/\s+/g, ' ').toLowerCase();
    return byKey.get(key) || aliases[key] || raw.trim().replace(/\s+/g, ' ');
  };
}

const canonicalMarket = canonicalLookup(MARKETS, MARKET_ALIASES);
const canonicalDepartment = canonicalLookup(DEPARTMENTS, DEPARTMENT_ALIASES);

/** Arrays, or legacy comma/semicolon separated text, as clean distinct values. */
function listOf(...values: unknown[]): string[] {
  const out: string[] = [];
  for (const value of values) {
    const parts = Array.isArray(value) ? value : typeof value === 'string' ? value.split(/[,;]/) : [];
    for (const part of parts) {
      const text = String(part ?? '').trim();
      if (text) out.push(text);
    }
    if (out.length) break;
  }
  return out;
}

export function marketsOf(data: FirebaseFirestore.DocumentData): string[] {
  return [...new Set(listOf(data.countries, data.country).map(canonicalMarket))];
}

export function departmentsOf(data: FirebaseFirestore.DocumentData): string[] {
  return [...new Set(listOf(data.department, data.departments).map(canonicalDepartment))];
}

/** Counts each request once in every value it lists; requests with none count as Unspecified. */
export function buildBreakdown(
  docs: FirebaseFirestore.DocumentData[],
  valuesOf: (data: FirebaseFirestore.DocumentData) => string[]
): Breakdown {
  const rows = new Map<string, BreakdownRow>();
  let multiValue = 0;
  let unspecified = 0;

  for (const data of docs) {
    const status = statusKeyOf(data.status || data.request_status);
    let labels = valuesOf(data);
    if (labels.length > 1) multiValue += 1;
    if (!labels.length) {
      unspecified += 1;
      labels = [UNSPECIFIED];
    }
    for (const label of labels) {
      const row =
        rows.get(label) ||
        ({ label, total: 0, ...Object.fromEntries(STATUS_KEYS.map((key) => [key, 0])) } as BreakdownRow);
      row.total += 1;
      row[status] += 1;
      rows.set(label, row);
    }
  }

  return {
    total: docs.length,
    multiValue,
    unspecified,
    rows: [...rows.values()].sort((a, b) => b.total - a.total || a.label.localeCompare(b.label)),
  };
}
