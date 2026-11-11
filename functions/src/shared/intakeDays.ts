import { validateTimeRequirementDays } from './domain';

/**
 * The live form has no time-requirement question; the team sets days in the app.
 * Only a value that was sent and is invalid needs review.
 */
export function resolveIntakeDays(raw: unknown): { days: number | null; daysError: string | null } {
  if (raw == null || String(raw).trim() === '') return { days: null, daysError: null };
  const daysError = validateTimeRequirementDays(raw);
  return { days: daysError ? null : Number(raw), daysError };
}
