/** Shared contracts for Automation Request Tracker (README §7). */

export type UserRole = 'admin' | 'member' | 'viewer';
export type UserStatus = 'invited' | 'active' | 'disabled';

export type Priority = 'low' | 'medium' | 'high';
export type RequestStatus =
  | 'scoping'
  | 'wip'
  | 'on_hold'
  | 'deferred'
  | 'solved'
  | 'closed';
export type Classification = 'very_short' | 'short_term' | 'project';
export type SlaState =
  | 'on_track'
  | 'due_soon'
  | 'overdue'
  | 'paused'
  | 'completed_on_time'
  | 'completed_late';

export type AssignmentSource = 'manual' | 'rule' | 'form' | 'fallback';

export type SoftwareTool = 'zapier' | 'make' | 'sunkinghub' | 'kazi' | 'other';

export type OutboxKind =
  | 'confirmation'
  | 'assignment'
  | 'sla'
  | 'follow_up'
  | 'digest'
  | 'requester_status';

export type OutboxStatus = 'pending' | 'sending' | 'sent' | 'failed' | 'dead';

export interface ImplementationLink {
  label: string;
  url: string;
  linkType?: 'zap' | 'scenario' | 'project' | 'supporting_resource';
}

export interface SoftwareUsage {
  tool: SoftwareTool;
  customSoftwareName?: string;
  links: ImplementationLink[];
}

export interface AutomationDocumentation {
  softwareUsed: SoftwareUsage[];
  googleDocUrl: string;
  documentationTitle?: string;
  processOwnerEmail: string;
  accessConfirmed: boolean;
  documentedBy: string;
  documentedAt?: string;
  updatedAt?: string;
}

export interface Assignment {
  userEmail: string;
  displayName: string;
  assignedBy: string;
  source: AssignmentSource;
  ruleId?: string;
  reason?: string;
  manualAssignmentLock: boolean;
  assignedAt?: string;
}

/**
 * Contributors who helped solve a request without owning it. The single
 * `assignment` above stays accountable for SLA notifications and completion
 * metrics; participants are recorded for workload visibility only.
 */
export const MAX_PARTICIPANTS = 4;

export type RequestParticipants = string[];

export interface TrackerRequestFlags {
  needsClarification: boolean;
  needsRework: boolean;
}

export const REQUEST_STATUSES: RequestStatus[] = [
  'scoping',
  'wip',
  'on_hold',
  'deferred',
  'solved',
  'closed',
];

export const PRIORITIES: Priority[] = ['low', 'medium', 'high'];

export const CLASSIFICATION_LABELS: Record<Classification, string> = {
  very_short: 'Very Short',
  short_term: 'Short-term',
  project: 'Project',
};

export const STATUS_LABELS: Record<RequestStatus, string> = {
  scoping: 'Scoping',
  wip: 'WIP',
  on_hold: 'On Hold',
  deferred: 'Deferred',
  solved: 'Solved',
  closed: 'Closed',
};

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Administrator',
  member: 'Member',
  viewer: 'Viewer',
};
