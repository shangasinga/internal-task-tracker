/**
 * Local CJS-friendly domain helpers for Cloud Functions.
 * Keep behavior aligned with packages/domain (canonical source + unit tests).
 */

export type Priority = 'low' | 'medium' | 'high';
export type Classification = 'very_short' | 'short_term' | 'project';

const VALID_PRIORITY: Priority[] = ['low', 'medium', 'high'];

export function normalizePriority(raw: unknown): Priority {
  if (raw == null || raw === '') return 'medium';
  const s = String(raw).trim().toLowerCase();
  if (VALID_PRIORITY.includes(s as Priority)) return s as Priority;
  return 'medium';
}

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

export function deriveClassification(days: number): Classification {
  if (days <= 21) return 'very_short';
  if (days <= 29) return 'short_term';
  return 'project';
}

export function formatTicketNumber(year: number, sequence: number): string {
  return `REQ-${year}-${String(sequence).padStart(6, '0')}`;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function computeSlaDueAt(
  submittedAt: Date,
  timeRequirementDays: number,
  totalPausedMilliseconds = 0
): Date {
  const base = submittedAt.getTime() + timeRequirementDays * MS_PER_DAY;
  return new Date(base + totalPausedMilliseconds);
}
