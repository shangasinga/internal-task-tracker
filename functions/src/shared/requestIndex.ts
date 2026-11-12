/**
 * Derived fields the request list queries on. Firestore can only filter on
 * exact values, so legacy spellings are normalised here once, server-side.
 */

export const STATUS_KEYS = ['scoping', 'wip', 'on_hold', 'deferred', 'solved', 'closed'] as const;
export type StatusKey = (typeof STATUS_KEYS)[number];
export type PriorityKey = 'critical' | 'high' | 'medium' | 'low';

export interface RequestIndexFields {
  statusKey: StatusKey;
  priorityKey: PriorityKey;
  assigneeKey: string;
  classKey: 'project' | 'task';
  searchKeywords: string[];
}

const MAX_KEYWORDS = 500;
const MIN_PREFIX = 2;
const MAX_PREFIX = 15;
const STOP_WORDS = new Set([
  'the', 'and', 'for', 'to', 'of', 'in', 'on', 'a', 'an', 'is', 'be', 'with', 'by', 'at', 'or', 'as', 'it',
  'this', 'that', 'from', 'are', 'we', 'our', 'will', 'can', 'so', 'if', 'all', 'into', 'not',
]);

export function statusKeyOf(status: unknown): StatusKey {
  const raw = String(status || '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
  if (raw === 'wip' || raw === 'in_progress' || raw === 'testing') return 'wip';
  if (raw === 'on_hold') return 'on_hold';
  if (raw === 'deferred' || raw === 'cancelled' || raw === 'canceled') return 'deferred';
  if (raw === 'solved' || raw === 'done' || raw === 'complete' || raw === 'completed') return 'solved';
  if (raw === 'closed') return 'closed';
  return 'scoping';
}

export function priorityKeyOf(priority: unknown): PriorityKey {
  const raw = String(priority || 'medium').trim().toLowerCase();
  if (raw === 'critical' || raw === 'high' || raw === 'low') return raw;
  return 'medium';
}

function text(value: unknown): string {
  if (value == null) return '';
  if (Array.isArray(value)) return value.map(text).join(' ');
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    return text(record.userEmail || record.email || record.name || record.label || '');
  }
  return String(value);
}

export function assigneeKeyOf(data: Record<string, unknown>): string {
  const assignment = data.assignment as Record<string, unknown> | null | undefined;
  const email = text(data.assigned_to || data.assignedTo || assignment?.userEmail).trim().toLowerCase();
  return email && email !== 'unassigned' ? email : 'unassigned';
}

function classKeyOf(data: Record<string, unknown>): 'project' | 'task' {
  if (data.classification === 'project' || data.derivedClassification === 'project') return 'project';
  const days = Number(data.timeRequirementDays || data.estimated_closure_days || 0);
  return days >= 30 && days <= 90 ? 'project' : 'task';
}

/** Lowercase words split on anything that is not a letter or digit. */
export function searchTokens(value: string): string[] {
  return String(value || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length >= 2 && !STOP_WORDS.has(token));
}

function addWithPrefixes(out: Set<string>, token: string) {
  const end = Math.min(token.length, MAX_PREFIX);
  for (let i = MIN_PREFIX; i <= end; i += 1) out.add(token.slice(0, i));
  out.add(token);
}

export function buildSearchKeywords(data: Record<string, unknown>): string[] {
  const out = new Set<string>();
  const ticket = text(data.ticketNumber || data.row_id).toLowerCase().trim();
  if (ticket) {
    out.add(ticket);
    const serial = ticket.match(/(\d+)$/);
    if (serial) out.add(String(Number(serial[1])));
  }
  const assignee = assigneeKeyOf(data);
  if (assignee !== 'unassigned') out.add(assignee);
  const requester = text(data.requesterEmail || data.requestor || data.requestedBy).toLowerCase().trim();
  if (requester.includes('@')) out.add(requester);

  const sources = [
    ticket,
    data.title,
    data.requestType,
    data.improvement_type,
    data.type,
    data.systems,
    data.systems_involved,
    data.systemsInvolved,
    data.department,
    data.departments,
    data.countries,
    data.categoryName,
    data.categoryTag,
    assignee !== 'unassigned' ? assignee : '',
    requester,
    data.description,
    data.improvement_description,
  ];
  for (const source of sources) {
    for (const token of searchTokens(text(source))) {
      if (out.size >= MAX_KEYWORDS) break;
      addWithPrefixes(out, token);
    }
  }
  return [...out].slice(0, MAX_KEYWORDS).sort();
}

export function requestIndexFields(data: Record<string, unknown>): RequestIndexFields {
  return {
    statusKey: statusKeyOf(data.status || data.request_status),
    priorityKey: priorityKeyOf(data.priority || data.request_priority),
    assigneeKey: assigneeKeyOf(data),
    classKey: classKeyOf(data),
    searchKeywords: buildSearchKeywords(data),
  };
}

export function indexChanged(data: Record<string, unknown>, next: RequestIndexFields): boolean {
  if (data.statusKey !== next.statusKey) return true;
  if (data.priorityKey !== next.priorityKey) return true;
  if (data.assigneeKey !== next.assigneeKey) return true;
  if (data.classKey !== next.classKey) return true;
  const current = Array.isArray(data.searchKeywords) ? data.searchKeywords : [];
  if (current.length !== next.searchKeywords.length) return true;
  return next.searchKeywords.some((word, i) => current[i] !== word);
}
