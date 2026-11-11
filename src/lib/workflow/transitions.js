/**
 * Client-side transition helpers wrapping @tracker/domain (README Phase 7).
 * Authoritative enforcement also lives in Security Rules + Cloud Functions.
 */
import {
  validateStatusTransition,
  isDocumentationComplete,
  evaluateSlaState,
  accumulatePause,
} from '@tracker/domain';
import { normalizeRequestStatus } from '../../constants/taskConstants';

export function prepareStatusChange({
  currentStatus,
  nextStatus,
  reason,
  deferralReviewDate,
  statusBeforePause,
  documentation,
}) {
  const from = normalizeRequestStatus(currentStatus);
  const to = normalizeRequestStatus(nextStatus);
  const documentationComplete = isDocumentationComplete(documentation);

  const result = validateStatusTransition({
    from,
    to,
    reason,
    deferralReviewDate,
    statusBeforePause,
    documentationComplete,
  });

  if (!result.ok) {
    return { ok: false, error: result.error };
  }

  const patch = {
    status: result.nextStatus || to,
    updatedAt: new Date().toISOString(),
  };

  if (to === 'on_hold') {
    patch.statusBeforePause = from;
    patch.onHoldReason = reason;
    patch.pauseStartedAt = new Date().toISOString();
  }

  if (to === 'deferred') {
    patch.statusBeforePause = from;
    patch.deferralReason = reason;
    patch.deferralReviewDate = deferralReviewDate;
    patch.pauseStartedAt = new Date().toISOString();
  }

  if (from === 'on_hold' || from === 'deferred') {
    // Resume: accumulate paused duration if pauseStartedAt present is caller responsibility
    patch.pauseStartedAt = null;
  }

  if (to === 'solved') {
    patch.solvedAt = new Date().toISOString();
  }

  if (from === 'solved' && to === 'wip') {
    patch.reopenedAt = new Date().toISOString();
    patch.reopenReason = reason;
  }

  if (to === 'closed') {
    patch.closedAt = new Date().toISOString();
    patch.closedReason = reason;
  }

  return { ok: true, patch, nextStatus: patch.status };
}

export function deriveRequestSlaState(request, now = new Date()) {
  const due = request.slaDueAt || request.dueDate || request.estimated_closure_date;
  if (!due) return 'on_track';
  return evaluateSlaState({
    status: normalizeRequestStatus(request.status),
    slaDueAt: due?.toDate ? due.toDate() : new Date(due),
    now,
  });
}

export { accumulatePause, validateStatusTransition, isDocumentationComplete };
