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
  topicWords: string[];
}

/**
 * Search box keywords stay small: each one is an index entry in every
 * composite index that includes searchKeywords (32 of them), and Firestore
 * rejects a write once a document passes 40,000 index entries.
 */
const MAX_KEYWORDS = 100;
const MAX_TOPIC_WORDS = 40;
const MAX_TOPIC_WORD = 15;
const MIN_PREFIX = 2;
const MAX_PREFIX = 15;
const STOP_WORDS = new Set([
  'the', 'and', 'for', 'to', 'of', 'in', 'on', 'a', 'an', 'is', 'be', 'with', 'by', 'at', 'or', 'as', 'it',
  'this', 'that', 'from', 'are', 'we', 'our', 'will', 'can', 'so', 'if', 'all', 'into', 'not',
]);

/**
 * Every request field the derived fields and status token are computed from,
 * plus the derived fields themselves (to detect changes). The nightly pass
 * loads only these. A test checks this list covers what the code reads.
 */
export const INDEX_SOURCE_FIELDS = [
  'status', 'request_status', 'priority', 'request_priority',
  'assigned_to', 'assignedTo', 'assignment',
  'classification', 'derivedClassification', 'timeRequirementDays', 'estimated_closure_days',
  'ticketNumber', 'row_id', 'requesterEmail', 'requestor', 'requestedBy', 'requesterName',
  'systems', 'systems_involved', 'systemsInvolved', 'department', 'departments',
  'title', 'requestType', 'type', 'improvement_type', 'description', 'improvement_description',
  'statusToken', 'statusKey', 'priorityKey', 'assigneeKey', 'classKey', 'searchKeywords', 'topicWords',
];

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

/** "jane.doe-k@x.com" -> "jane doe k": the requester's name as written in their email. */
function nameFromEmail(email: string): string {
  return email.includes('@') ? email.split('@')[0].replace(/[._-]+/g, ' ') : '';
}

/**
 * Search box keywords: request ID, requester (email and name), systems and
 * department, each word with its prefixes so partial typing matches. The
 * assignee email is kept whole (no prefixes) so searching an email still works.
 * Description and title words are not searchable here; they live in topicWords.
 */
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
    data.requesterName,
    nameFromEmail(requester),
    data.systems,
    data.systems_involved,
    data.systemsInvolved,
    data.department,
    data.departments,
  ];
  for (const source of sources) {
    for (const token of searchTokens(text(source))) {
      if (out.size >= MAX_KEYWORDS) break;
      addWithPrefixes(out, token);
    }
  }
  return [...out].slice(0, MAX_KEYWORDS).sort();
}

/** Words ignored when matching similar requests. Keep in step with src/lib/firestore/similarRequests.js. */
export const TOPIC_IGNORED = new Set([
  'the', 'and', 'for', 'to', 'of', 'in', 'on', 'is', 'be', 'with', 'by', 'at', 'or', 'as', 'it', 'this', 'that',
  'from', 'are', 'we', 'our', 'will', 'can', 'so', 'if', 'all', 'into', 'not', 'request', 'requests', 'need',
  'needs', 'please', 'kindly', 'team', 'would', 'like', 'new', 'update', 'issue', 'help', 'also', 'able', 'have',
  'has', 'there', 'when', 'which', 'they', 'them', 'their', 'should', 'could', 'been', 'being', 'more', 'some',
  'other', 'using', 'used', 'use', 'via', 'per', 'etc', 'want', 'make', 'get', 'you', 'your', 'any', 'one',
]);

function topicWordsOf(value: unknown): string[] {
  return text(value)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length >= 3 && !TOPIC_IGNORED.has(word) && !/^\d+$/.test(word))
    .map((word) => word.slice(0, MAX_TOPIC_WORD));
}

/**
 * Whole words saying what a request is about, for "similar solved requests":
 * title, type and systems first, then description words, longest first.
 */
export function buildTopicWords(data: Record<string, unknown>): string[] {
  const primary = [
    ...topicWordsOf(data.title),
    ...topicWordsOf(data.requestType || data.type || data.improvement_type),
    ...topicWordsOf(data.systems || data.systems_involved || data.systemsInvolved),
  ];
  const secondary = topicWordsOf(data.description || data.improvement_description).sort((a, b) => b.length - a.length);
  return [...new Set([...primary, ...secondary])].slice(0, MAX_TOPIC_WORDS).sort();
}

export function requestIndexFields(data: Record<string, unknown>): RequestIndexFields {
  return {
    statusKey: statusKeyOf(data.status || data.request_status),
    priorityKey: priorityKeyOf(data.priority || data.request_priority),
    assigneeKey: assigneeKeyOf(data),
    classKey: classKeyOf(data),
    searchKeywords: buildSearchKeywords(data),
    topicWords: buildTopicWords(data),
  };
}

export function indexChanged(data: Record<string, unknown>, next: RequestIndexFields): boolean {
  if (data.statusKey !== next.statusKey) return true;
  if (data.priorityKey !== next.priorityKey) return true;
  if (data.assigneeKey !== next.assigneeKey) return true;
  if (data.classKey !== next.classKey) return true;
  return listChanged(data.searchKeywords, next.searchKeywords) || listChanged(data.topicWords, next.topicWords);
}

function listChanged(stored: unknown, next: string[]): boolean {
  const current = Array.isArray(stored) ? stored : [];
  if (current.length !== next.length) return true;
  return next.some((word, i) => current[i] !== word);
}
