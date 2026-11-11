import type { Assignment, AssignmentSource } from '@tracker/contracts';

export type RoutingRuleKind = 'specific' | 'keyword';

export interface RoutingRuleMatch {
  id: string;
  kind: RoutingRuleKind;
  /** Lower number = higher precedence within the same kind. */
  priority: number;
  assigneeEmail: string;
  displayName?: string;
}

export interface RoutingCandidate {
  email: string;
  displayName?: string;
  /** False when the form assignee is not an active admin/member. */
  eligible: boolean;
}

export interface RoutingInput {
  /** Existing assignment that must never be overwritten by automatic routing. */
  existingAssignment?: Pick<
    Assignment,
    'userEmail' | 'displayName' | 'manualAssignmentLock' | 'source' | 'ruleId' | 'reason'
  > | null;
  /** Specific multi-field rules already filtered to those that match the request. */
  matchingSpecificRules?: RoutingRuleMatch[];
  /** Keyword rules already filtered to those that match the request. */
  matchingKeywordRules?: RoutingRuleMatch[];
  /** Validated form “Assign To” value (stage 4). */
  formAssignee?: RoutingCandidate | null;
  /** Fallback triage owner from settings (stage 5). */
  fallbackOwner?: RoutingCandidate | null;
}

export interface RoutingResult {
  assigneeEmail: string;
  displayName: string;
  source: AssignmentSource;
  ruleId?: string;
  reason: string;
  manualAssignmentLock: boolean;
}

function pickHighestPriority(rules: RoutingRuleMatch[]): RoutingRuleMatch | null {
  if (!rules.length) return null;
  return [...rules].sort((a, b) => {
    if (a.priority !== b.priority) return a.priority - b.priority;
    return a.id.localeCompare(b.id);
  })[0];
}

function fromRule(rule: RoutingRuleMatch, source: AssignmentSource): RoutingResult {
  return {
    assigneeEmail: rule.assigneeEmail.trim().toLowerCase(),
    displayName: rule.displayName || rule.assigneeEmail,
    source,
    ruleId: rule.id,
    reason: source === 'rule' ? `Matched ${rule.kind} routing rule` : 'Matched routing rule',
    manualAssignmentLock: false,
  };
}

/**
 * Pure routing precedence (README §3.5 / Phase 6):
 * Manual > specific rule > keyword rule > valid form assignee > fallback
 *
 * Automatic routing never overrides an existing manual assignment lock.
 */
export function resolveRouting(input: RoutingInput): RoutingResult | null {
  const existing = input.existingAssignment;
  if (existing?.manualAssignmentLock && existing.userEmail) {
    return {
      assigneeEmail: existing.userEmail.trim().toLowerCase(),
      displayName: existing.displayName || existing.userEmail,
      source: 'manual',
      ruleId: existing.ruleId,
      reason: existing.reason || 'Manual assignment lock',
      manualAssignmentLock: true,
    };
  }

  // Also treat an existing assignment with source manual as locked even if the flag was omitted.
  if (existing?.source === 'manual' && existing.userEmail) {
    return {
      assigneeEmail: existing.userEmail.trim().toLowerCase(),
      displayName: existing.displayName || existing.userEmail,
      source: 'manual',
      ruleId: existing.ruleId,
      reason: existing.reason || 'Manual assignment',
      manualAssignmentLock: true,
    };
  }

  const specific = pickHighestPriority(input.matchingSpecificRules || []);
  if (specific?.assigneeEmail) {
    return fromRule(specific, 'rule');
  }

  const keyword = pickHighestPriority(input.matchingKeywordRules || []);
  if (keyword?.assigneeEmail) {
    return fromRule(keyword, 'rule');
  }

  const form = input.formAssignee;
  if (form?.eligible && form.email) {
    return {
      assigneeEmail: form.email.trim().toLowerCase(),
      displayName: form.displayName || form.email,
      source: 'form',
      reason: 'Form Assign To',
      manualAssignmentLock: false,
    };
  }

  const fallback = input.fallbackOwner;
  if (fallback?.eligible && fallback.email) {
    return {
      assigneeEmail: fallback.email.trim().toLowerCase(),
      displayName: fallback.displayName || fallback.email,
      source: 'fallback',
      reason: 'Fallback triage owner',
      manualAssignmentLock: false,
    };
  }

  return null;
}
