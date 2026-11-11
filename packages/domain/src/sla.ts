import type { RequestStatus, SlaState } from '@tracker/contracts';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** slaDueAt = submittedAt + timeRequirementDays (+ paused duration already excluded via totalPaused). */
export function computeSlaDueAt(
  submittedAt: Date,
  timeRequirementDays: number,
  totalPausedMilliseconds = 0
): Date {
  const base = submittedAt.getTime() + timeRequirementDays * MS_PER_DAY;
  return new Date(base + totalPausedMilliseconds);
}

export function isSlaPausedStatus(status: RequestStatus): boolean {
  return status === 'on_hold' || status === 'deferred';
}

/**
 * Accumulate pause duration when leaving a paused status.
 * pausedAt → now is added to totalPausedMilliseconds.
 */
export function accumulatePause(
  totalPausedMilliseconds: number,
  pausedAt: Date | null | undefined,
  resumedAt: Date = new Date()
): number {
  if (!pausedAt) return totalPausedMilliseconds;
  const delta = Math.max(0, resumedAt.getTime() - pausedAt.getTime());
  return totalPausedMilliseconds + delta;
}

export interface SlaEvaluationInput {
  status: RequestStatus;
  slaDueAt: Date;
  now?: Date;
  solvedAt?: Date | null;
  dueSoonHours?: number;
}

export function evaluateSlaState(input: SlaEvaluationInput): SlaState {
  const {
    status,
    slaDueAt,
    now = new Date(),
    solvedAt = null,
    dueSoonHours = 24,
  } = input;

  if (status === 'solved' || status === 'closed') {
    const end = solvedAt || now;
    return end.getTime() <= slaDueAt.getTime()
      ? 'completed_on_time'
      : 'completed_late';
  }

  if (isSlaPausedStatus(status)) return 'paused';

  const msLeft = slaDueAt.getTime() - now.getTime();
  if (msLeft < 0) return 'overdue';
  if (msLeft <= dueSoonHours * 60 * 60 * 1000) return 'due_soon';
  return 'on_track';
}

/** Elapsed handling time excluding paused milliseconds. */
export function elapsedHandlingMs(
  submittedAt: Date,
  endAt: Date,
  totalPausedMilliseconds: number
): number {
  return Math.max(0, endAt.getTime() - submittedAt.getTime() - totalPausedMilliseconds);
}
