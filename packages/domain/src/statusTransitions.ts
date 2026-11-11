import type { RequestStatus, UserRole } from '@tracker/contracts';

export type ActiveWorkStatus = 'scoping' | 'wip';

const ALLOWED: Record<RequestStatus, RequestStatus[]> = {
  scoping: ['wip', 'on_hold', 'deferred', 'solved', 'closed'],
  wip: ['on_hold', 'deferred', 'solved', 'closed'],
  on_hold: ['closed'], // resume handled specially → statusBeforePause
  deferred: ['scoping', 'closed'],
  solved: ['wip', 'closed'], // reopen → wip
  closed: [], // terminal
};

export interface TransitionInput {
  from: RequestStatus;
  to: RequestStatus;
  reason?: string;
  deferralReviewDate?: Date | string | null;
  statusBeforePause?: ActiveWorkStatus | null;
  documentationComplete?: boolean;
  /** Required when transitioning to closed (admin or member only). */
  actorRole?: UserRole | null;
}

export interface TransitionResult {
  ok: boolean;
  error?: string;
  nextStatus?: RequestStatus;
  resumeTo?: ActiveWorkStatus;
}

export function canTransition(from: RequestStatus, to: RequestStatus): boolean {
  if (from === 'on_hold' && (to === 'scoping' || to === 'wip')) return true; // resume
  return (ALLOWED[from] || []).includes(to);
}

/**
 * Validate a status transition per README §3.4.
 * Callers must supply documentationComplete=true when transitioning to solved.
 * Closed requires a reason and actorRole of admin or member.
 * Reopen (solved → wip) requires a reason.
 */
export function validateStatusTransition(input: TransitionInput): TransitionResult {
  const {
    from,
    to,
    reason,
    deferralReviewDate,
    statusBeforePause,
    documentationComplete,
    actorRole,
  } = input;

  if (from === to) {
    return { ok: false, error: 'Status is unchanged' };
  }

  // Resume from On Hold
  if (from === 'on_hold' && (to === 'scoping' || to === 'wip')) {
    const resumeTo = statusBeforePause || 'scoping';
    if (to !== resumeTo) {
      return {
        ok: false,
        error: `On Hold must resume to previous status (${resumeTo})`,
      };
    }
    return { ok: true, nextStatus: resumeTo, resumeTo };
  }

  if (!canTransition(from, to)) {
    return { ok: false, error: `Transition ${from} → ${to} is not allowed` };
  }

  if (to === 'on_hold') {
    if (!reason?.trim()) return { ok: false, error: 'On Hold requires a reason' };
    if (from !== 'scoping' && from !== 'wip') {
      return { ok: false, error: 'Only Scoping or WIP can move On Hold' };
    }
  }

  if (to === 'deferred') {
    if (!reason?.trim()) return { ok: false, error: 'Deferred requires a reason' };
    if (!deferralReviewDate) {
      return { ok: false, error: 'Deferred requires a deferral review date' };
    }
  }

  if (to === 'solved') {
    if (from === 'on_hold' || from === 'deferred') {
      return { ok: false, error: 'Resume paused work before marking Solved' };
    }
    if (!documentationComplete) {
      return {
        ok: false,
        error: 'Complete implementation documentation before marking Solved',
      };
    }
  }

  if (from === 'solved' && to === 'wip') {
    if (!reason?.trim()) return { ok: false, error: 'Reopen requires a reason' };
  }

  if (to === 'closed') {
    if (!reason?.trim()) return { ok: false, error: 'Closed requires a reason' };
    if (actorRole !== 'admin' && actorRole !== 'member') {
      return {
        ok: false,
        error: 'Only administrators or members can close a request',
      };
    }
  }

  return { ok: true, nextStatus: to };
}
