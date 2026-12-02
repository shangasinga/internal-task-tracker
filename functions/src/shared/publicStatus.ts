/**
 * What a requester may see about their request through its private status link.
 * Only these fields leave the backend; notes, emails and documentation never do.
 */
import { randomBytes } from 'crypto';
import { statusKeyOf, StatusKey } from './requestIndex';

export const STATUS_TOKEN_PATTERN = /^[a-f0-9]{32}$/;

export function newStatusToken(): string {
  return randomBytes(16).toString('hex');
}

export function hasStatusToken(data: Record<string, unknown>): boolean {
  return typeof data.statusToken === 'string' && STATUS_TOKEN_PATTERN.test(data.statusToken);
}

/** Request fields read for the status page, so the query fetches nothing else. */
export const PUBLIC_SOURCE_FIELDS = [
  'ticketNumber', 'row_id', 'title', 'status', 'request_status', 'submittedAt', 'createdAt', 'timestamp',
  'updated_at', 'updatedAt', 'solvedAt', 'slaDueAt', 'estimated_closure_date', 'assigned_to', 'assignedTo',
];

const STATUS_LABELS: Record<StatusKey, string> = {
  scoping: 'Received, being scoped',
  wip: 'In progress',
  on_hold: 'On hold',
  deferred: 'Deferred',
  solved: 'Solved',
  closed: 'Closed',
};

export interface PublicStatus {
  ticketNumber: string;
  title: string;
  status: StatusKey;
  statusLabel: string;
  submittedAt: string | null;
  updatedAt: string | null;
  expectedBy: string | null;
  solvedAt: string | null;
  owner: string | null;
}

function iso(value: unknown): string | null {
  if (!value) return null;
  const maybe = value as { toDate?: () => Date };
  const date = typeof maybe.toDate === 'function' ? maybe.toDate() : new Date(String(value));
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/** "jane.doe@sunking.com" -> "Jane". The email itself is never shown. */
export function ownerFirstName(value: unknown): string | null {
  const email = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (!email.includes('@')) return null;
  const first = email.split('@')[0].split(/[._-]/)[0].replace(/[^a-z]/g, '');
  return first ? first.charAt(0).toUpperCase() + first.slice(1) : null;
}

export function publicStatus(data: Record<string, unknown>): PublicStatus {
  const status = statusKeyOf(data.status || data.request_status);
  const active = status === 'scoping' || status === 'wip';
  const ticketNumber = String(data.ticketNumber || data.row_id || '');
  return {
    ticketNumber,
    title: String(data.title || ticketNumber).slice(0, 160),
    status,
    statusLabel: STATUS_LABELS[status],
    submittedAt: iso(data.submittedAt || data.createdAt || data.timestamp),
    updatedAt: iso(data.updated_at || data.updatedAt),
    expectedBy: active ? iso(data.slaDueAt || data.estimated_closure_date) : null,
    solvedAt: status === 'solved' ? iso(data.solvedAt) : null,
    owner: ownerFirstName(data.assigned_to || data.assignedTo),
  };
}
