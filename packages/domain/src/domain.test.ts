import { describe, expect, it } from 'vitest';
import {
  deriveClassification,
  normalizePriority,
  validateTimeRequirementDays,
  validateStatusTransition,
  computeSlaDueAt,
  evaluateSlaState,
  isDocumentationComplete,
  formatTicketNumber,
  resolveRouting,
} from '../src/index';

describe('priority', () => {
  it('defaults invalid to medium', () => {
    expect(normalizePriority(null)).toBe('medium');
    expect(normalizePriority('urgent')).toBe('medium');
    expect(normalizePriority('HIGH')).toBe('high');
  });
});

describe('classification boundaries', () => {
  it('rejects invalid days', () => {
    expect(validateTimeRequirementDays(0)).toBeTruthy();
    expect(validateTimeRequirementDays(-1)).toBeTruthy();
    expect(validateTimeRequirementDays(1.5)).toBeTruthy();
    expect(validateTimeRequirementDays(91)).toBeTruthy();
  });

  it('maps 1 and 21 → very_short', () => {
    expect(deriveClassification(1)).toBe('very_short');
    expect(deriveClassification(21)).toBe('very_short');
  });

  it('maps 22 and 29 → short_term', () => {
    expect(deriveClassification(22)).toBe('short_term');
    expect(deriveClassification(29)).toBe('short_term');
  });

  it('maps 30 and 90 → project', () => {
    expect(deriveClassification(30)).toBe('project');
    expect(deriveClassification(90)).toBe('project');
  });
});

describe('status transitions', () => {
  it('allows scoping → wip', () => {
    expect(validateStatusTransition({ from: 'scoping', to: 'wip' }).ok).toBe(true);
  });

  it('requires reason for on_hold', () => {
    expect(validateStatusTransition({ from: 'wip', to: 'on_hold' }).ok).toBe(false);
    expect(
      validateStatusTransition({ from: 'wip', to: 'on_hold', reason: 'Blocked' }).ok
    ).toBe(true);
  });

  it('blocks solved without documentation', () => {
    expect(
      validateStatusTransition({ from: 'wip', to: 'solved', documentationComplete: false }).ok
    ).toBe(false);
  });

  it('allows solved with documentation', () => {
    expect(
      validateStatusTransition({ from: 'wip', to: 'solved', documentationComplete: true }).ok
    ).toBe(true);
  });

  it('resumes on_hold to statusBeforePause', () => {
    const r = validateStatusTransition({
      from: 'on_hold',
      to: 'wip',
      statusBeforePause: 'wip',
    });
    expect(r.ok).toBe(true);
    expect(r.nextStatus).toBe('wip');
  });

  it('requires reopen reason', () => {
    expect(
      validateStatusTransition({ from: 'solved', to: 'wip' }).ok
    ).toBe(false);
    expect(
      validateStatusTransition({
        from: 'solved',
        to: 'wip',
        reason: 'Regression found',
      }).ok
    ).toBe(true);
  });

  it('closed requires reason and admin/member', () => {
    expect(
      validateStatusTransition({
        from: 'wip',
        to: 'closed',
        reason: 'Duplicate',
        actorRole: 'viewer',
      }).ok
    ).toBe(false);
    expect(
      validateStatusTransition({
        from: 'wip',
        to: 'closed',
        actorRole: 'admin',
      }).ok
    ).toBe(false);
    expect(
      validateStatusTransition({
        from: 'scoping',
        to: 'closed',
        reason: 'Out of scope',
        actorRole: 'member',
      }).ok
    ).toBe(true);
  });
});

describe('routing precedence', () => {
  const specific = {
    id: 'rule-specific',
    kind: 'specific' as const,
    priority: 10,
    assigneeEmail: 'specific@example.com',
    displayName: 'Specific',
  };
  const keyword = {
    id: 'rule-keyword',
    kind: 'keyword' as const,
    priority: 1,
    assigneeEmail: 'keyword@example.com',
    displayName: 'Keyword',
  };
  const formAssignee = {
    email: 'form@example.com',
    displayName: 'Form User',
    eligible: true,
  };
  const fallbackOwner = {
    email: 'fallback@example.com',
    displayName: 'Fallback',
    eligible: true,
  };

  it('Manual > specific > keyword > form > fallback', () => {
    const manual = resolveRouting({
      existingAssignment: {
        userEmail: 'manual@example.com',
        displayName: 'Manual',
        manualAssignmentLock: true,
        source: 'manual',
      },
      matchingSpecificRules: [specific],
      matchingKeywordRules: [keyword],
      formAssignee,
      fallbackOwner,
    });
    expect(manual?.source).toBe('manual');
    expect(manual?.assigneeEmail).toBe('manual@example.com');

    const bySpecific = resolveRouting({
      matchingSpecificRules: [specific],
      matchingKeywordRules: [keyword],
      formAssignee,
      fallbackOwner,
    });
    expect(bySpecific?.source).toBe('rule');
    expect(bySpecific?.assigneeEmail).toBe('specific@example.com');
    expect(bySpecific?.ruleId).toBe('rule-specific');

    const byKeyword = resolveRouting({
      matchingKeywordRules: [keyword],
      formAssignee,
      fallbackOwner,
    });
    expect(byKeyword?.source).toBe('rule');
    expect(byKeyword?.assigneeEmail).toBe('keyword@example.com');

    const byForm = resolveRouting({
      formAssignee,
      fallbackOwner,
    });
    expect(byForm?.source).toBe('form');
    expect(byForm?.assigneeEmail).toBe('form@example.com');

    const byFallback = resolveRouting({ fallbackOwner });
    expect(byFallback?.source).toBe('fallback');
    expect(byFallback?.assigneeEmail).toBe('fallback@example.com');
  });

  it('ignores ineligible form assignee and uses fallback', () => {
    const r = resolveRouting({
      formAssignee: { ...formAssignee, eligible: false },
      fallbackOwner,
    });
    expect(r?.source).toBe('fallback');
  });

  it('never overrides manual lock with automatic rules', () => {
    const r = resolveRouting({
      existingAssignment: {
        userEmail: 'locked@example.com',
        displayName: 'Locked',
        manualAssignmentLock: true,
        source: 'manual',
      },
      matchingSpecificRules: [specific],
    });
    expect(r?.assigneeEmail).toBe('locked@example.com');
    expect(r?.manualAssignmentLock).toBe(true);
  });
});

describe('sla', () => {
  it('computes due date from submitted + days', () => {
    const submitted = new Date('2026-01-01T00:00:00.000Z');
    const due = computeSlaDueAt(submitted, 10, 0);
    expect(due.toISOString()).toBe('2026-01-11T00:00:00.000Z');
  });

  it('marks overdue when past due', () => {
    expect(
      evaluateSlaState({
        status: 'wip',
        slaDueAt: new Date('2020-01-01'),
        now: new Date('2026-01-01'),
      })
    ).toBe('overdue');
  });

  it('marks paused for on_hold', () => {
    expect(
      evaluateSlaState({
        status: 'on_hold',
        slaDueAt: new Date('2030-01-01'),
      })
    ).toBe('paused');
  });

  it('stops SLA for closed', () => {
    expect(
      evaluateSlaState({
        status: 'closed',
        slaDueAt: new Date('2030-01-01'),
        now: new Date('2026-01-01'),
      })
    ).toBe('completed_on_time');
  });
});

describe('documentation', () => {
  it('requires software + google doc + access', () => {
    expect(isDocumentationComplete(undefined)).toBe(false);
    expect(
      isDocumentationComplete({
        softwareUsed: [
          {
            tool: 'zapier',
            links: [{ label: 'Zap', url: 'https://zapier.com/app/1' }],
          },
        ],
        googleDocUrl: 'https://docs.google.com/document/d/abc',
        processOwnerEmail: 'a@b.com',
        accessConfirmed: true,
        documentedBy: 'a@b.com',
      })
    ).toBe(true);
  });
});

describe('ticket numbers', () => {
  it('formats REQ-YYYY-######', () => {
    expect(formatTicketNumber(2026, 142)).toBe('REQ-2026-000142');
  });
});
