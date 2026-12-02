/** Links in emails always point at the live app, even when sent from a local build. */
export const PUBLIC_APP_URL = 'https://bms-task-mgt.web.app';

const TOKEN_PATTERN = /^[a-f0-9]{32}$/;

/** The requester's private status page for a request, or '' until its token exists. */
export function statusLinkFor(row) {
  const token = typeof row?.statusToken === 'string' ? row.statusToken : '';
  return TOKEN_PATTERN.test(token) ? `${PUBLIC_APP_URL}/status/${token}` : '';
}

export async function fetchPublicStatus(token) {
  if (!TOKEN_PATTERN.test(String(token || ''))) return null;
  const res = await fetch(`/api/status/${token}`, { headers: { Accept: 'application/json' } });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error('Status could not be loaded');
  const body = await res.json();
  return body?.request || null;
}
