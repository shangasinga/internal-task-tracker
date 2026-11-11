/** Flat string fields so a Zapier email step can address and describe the reminder. */
type StampLike = { toDate?: () => Date } | Date | string | null | undefined;

function iso(value: StampLike): string {
  try {
    if (!value) return '';
    if (value instanceof Date) return Number.isNaN(value.getTime()) ? '' : value.toISOString();
    if (typeof value === 'object' && typeof value.toDate === 'function') return value.toDate().toISOString();
    return String(value);
  } catch {
    return '';
  }
}

function text(value: unknown): string {
  if (value == null) return '';
  if (Array.isArray(value)) return value.map(text).filter(Boolean).join(', ');
  if (typeof value === 'object') {
    const v = value as Record<string, unknown>;
    return text(v.userEmail ?? v.email ?? '');
  }
  return String(value).trim();
}

export function reminderPayload(
  requestId: string,
  data: Record<string, unknown>,
  reminder: string,
  event: string
): Record<string, string> {
  const description = text(data.description ?? data.improvement_description);
  const assignee =
    text(data.assigned_to) || text(data.assignedTo) || text(data.assignment) || text(data.submittedAssignee);
  return {
    event,
    reminder,
    requestId,
    ticketNumber: text(data.ticketNumber) || requestId,
    title: description.slice(0, 80),
    description,
    status: text(data.status),
    priority: text(data.priority),
    requesterEmail: text(data.requesterEmail),
    assigneeEmail: assignee,
    slaDueAt: iso(data.slaDueAt as StampLike),
    estimatedClosureDate: text(data.estimated_closure_date),
    deferralReviewDate: iso(data.deferralReviewDate as StampLike),
  };
}
