export {
  normalizePriority,
  validateTimeRequirementDays,
  parseTimeRequirementDays,
  deriveClassification,
} from './priorityClassification';

export {
  canTransition,
  validateStatusTransition,
} from './statusTransitions';
export type { TransitionInput, TransitionResult, ActiveWorkStatus } from './statusTransitions';

export {
  computeSlaDueAt,
  isSlaPausedStatus,
  accumulatePause,
  evaluateSlaState,
  elapsedHandlingMs,
} from './sla';
export type { SlaEvaluationInput } from './sla';

export {
  validateSoftwareUsage,
  validateAutomationDocumentation,
  isDocumentationComplete,
} from './documentation';

export { resolveRouting } from './routing';
export type {
  RoutingRuleKind,
  RoutingRuleMatch,
  RoutingCandidate,
  RoutingInput,
  RoutingResult,
} from './routing';

/** Ticket numbers: REQ-YYYY-###### */
export function formatTicketNumber(year: number, sequence: number): string {
  return `REQ-${year}-${String(sequence).padStart(6, '0')}`;
}

export function parseTicketNumber(ticket: string): { year: number; sequence: number } | null {
  const m = /^REQ-(\d{4})-(\d{6})$/.exec(String(ticket || '').trim());
  if (!m) return null;
  return { year: Number(m[1]), sequence: Number(m[2]) };
}
