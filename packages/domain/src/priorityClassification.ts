import type { Classification, Priority } from '@tracker/contracts';

const VALID: Priority[] = ['low', 'medium', 'high'];

/** Normalize submitted priority; invalid/missing → medium. */
export function normalizePriority(raw: unknown): Priority {
  if (raw == null || raw === '') return 'medium';
  const s = String(raw).trim().toLowerCase();
  if (VALID.includes(s as Priority)) return s as Priority;
  return 'medium';
}

/**
 * Validate timeRequirementDays (1–90 integer).
 * Returns error message or null if valid.
 */
export function validateTimeRequirementDays(raw: unknown): string | null {
  if (raw === null || raw === undefined || raw === '') {
    return 'Time requirement (days) is required';
  }
  if (typeof raw === 'number' && !Number.isInteger(raw)) {
    return 'Time requirement must be a whole number of days';
  }
  const n = typeof raw === 'number' ? raw : Number(String(raw).trim());
  if (!Number.isFinite(n) || !Number.isInteger(n)) {
    return 'Time requirement must be a whole number of days';
  }
  if (n < 1 || n > 90) {
    return 'Time requirement must be an integer from 1 through 90';
  }
  return null;
}

export function parseTimeRequirementDays(raw: unknown): number {
  const err = validateTimeRequirementDays(raw);
  if (err) throw new Error(err);
  return typeof raw === 'number' ? raw : Number(String(raw).trim());
}

/** Classification is derived only from days — never set independently. */
export function deriveClassification(days: number): Classification {
  const err = validateTimeRequirementDays(days);
  if (err) throw new Error(err);
  if (days <= 21) return 'very_short';
  if (days <= 29) return 'short_term';
  return 'project';
}
