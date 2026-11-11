/**
 * Pure routing precedence — keep aligned with packages/domain/src/routing.ts.
 * Manual > specific rule > keyword rule > valid form assignee > fallback
 */

export type AssignmentSource = 'manual' | 'rule' | 'form' | 'fallback';

export interface RoutingRuleMatch {
  id: string;
  kind: 'specific' | 'keyword';
  priority: number;
  assigneeEmail: string;
  displayName?: string;
}

export interface RoutingCandidate {
  email: string;
  displayName?: string;
  eligible: boolean;
}

export interface RoutingInput {
  existingAssignment?: {
    userEmail: string;
    displayName?: string;
    manualAssignmentLock?: boolean;
    source?: AssignmentSource;
    ruleId?: string;
    reason?: string;
  } | null;
  matchingSpecificRules?: RoutingRuleMatch[];
  matchingKeywordRules?: RoutingRuleMatch[];
  formAssignee?: RoutingCandidate | null;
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

function fromRule(rule: RoutingRuleMatch): RoutingResult {
  return {
    assigneeEmail: rule.assigneeEmail.trim().toLowerCase(),
    displayName: rule.displayName || rule.assigneeEmail,
    source: 'rule',
    ruleId: rule.id,
    reason: `Matched ${rule.kind} routing rule`,
    manualAssignmentLock: false,
  };
}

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
  if (specific?.assigneeEmail) return fromRule(specific);

  const keyword = pickHighestPriority(input.matchingKeywordRules || []);
  if (keyword?.assigneeEmail) return fromRule(keyword);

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
