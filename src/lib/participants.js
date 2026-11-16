/**
 * Pure helpers for the request "participants" feature (contributors who helped
 * solve a request without owning it). Owner (`assigned_to`) stays the single
 * accountable assignee — SLA notifications and completion metrics are untouched.
 */

export const MAX_PARTICIPANTS = 4;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Accepts an array or comma-separated string; returns deduped lowercase emails. */
export function normalizeParticipants(value) {
  const raw = Array.isArray(value)
    ? value
    : String(value || '')
        .split(',')
        .map((part) => part.trim());
  const seen = new Set();
  const out = [];
  for (const item of raw) {
    const email = String(item || '').trim().toLowerCase();
    if (!email || seen.has(email)) continue;
    seen.add(email);
    out.push(email);
  }
  return out;
}

/**
 * Active admin/member users, minus the owner, minus already-selected people.
 * `users` entries need at least `email`, plus the fields `isEligibleAssignee` reads.
 */
export function participantOptions(users, { excludeEmail = '', selected = [] } = {}) {
  const owner = String(excludeEmail || '').trim().toLowerCase();
  const taken = new Set(normalizeParticipants(selected));
  return (Array.isArray(users) ? users : [])
    .filter((user) => {
      const email = String(user?.email || '').trim().toLowerCase();
      if (!email || email === owner || taken.has(email)) return false;
      return isEligibleParticipantUser(user);
    })
    .map((user) => ({
      value: String(user.email).trim().toLowerCase(),
      label: user.displayName || String(user.email).split('@')[0],
    }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

export function isEligibleParticipantUser(user) {
  if (!user) return false;
  if (user.isActive === false || user.status === 'disabled') return false;
  const role = String(user.role || '').toLowerCase();
  return ['admin', 'administrator', 'super_admin', 'super-admin', 'member', 'team_lead', 'team-lead', 'contributor', 'team-member'].includes(role);
}

/**
 * Validates a normalized participant list against business rules.
 * `eligibleEmails` is a Set/list of emails allowed to participate (active admins/members).
 * Returns { valid: true, value } or { valid: false, error }.
 */
export function validateParticipants(list, { ownerEmail = '', eligibleEmails = [] } = {}) {
  const value = normalizeParticipants(list);
  if (value.length > MAX_PARTICIPANTS) {
    return { valid: false, error: `Choose at most ${MAX_PARTICIPANTS} participants.` };
  }
  const owner = String(ownerEmail || '').trim().toLowerCase();
  if (owner && value.includes(owner)) {
    return { valid: false, error: 'The owner is already accountable; pick other contributors.' };
  }
  for (const email of value) {
    if (!EMAIL_PATTERN.test(email)) {
      return { valid: false, error: `"${email}" is not a valid email address.` };
    }
    if (Array.isArray(eligibleEmails) && eligibleEmails.length && !eligibleEmails.includes(email)) {
      return { valid: false, error: `"${email}" is not an active Administrator or Member.` };
    }
  }
  return { valid: true, value };
}
