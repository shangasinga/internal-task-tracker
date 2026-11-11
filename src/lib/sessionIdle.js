export const LAST_ACTIVITY_KEY = 'bms.lastActivityAt';
export const DEFAULT_SESSION_TIMEOUT_HOURS = 1;
export const SESSION_TIMEOUT_CHOICES = [1, 8, 24];

/** 1 hour until an admin saves Security settings. A saved 1, 8, or 24 hour choice is then used. */
export function resolveSessionTimeoutHours(settings) {
  const hours = Number(settings?.sessionTimeoutHours);
  if (settings?.sessionTimeoutConfigured === true && SESSION_TIMEOUT_CHOICES.includes(hours)) {
    return hours;
  }
  return DEFAULT_SESSION_TIMEOUT_HOURS;
}

export function sessionTimeoutMs(hours) {
  return resolveSessionTimeoutHours(
    typeof hours === 'number'
      ? { sessionTimeoutHours: hours, sessionTimeoutConfigured: true }
      : hours
  ) * 60 * 60 * 1000;
}

export function readLastActivity(storage = globalThis.localStorage) {
  const raw = Number(storage?.getItem?.(LAST_ACTIVITY_KEY));
  return Number.isFinite(raw) && raw > 0 ? raw : 0;
}

export function writeLastActivity(now, storage = globalThis.localStorage) {
  storage?.setItem?.(LAST_ACTIVITY_KEY, String(now));
}

export function clearLastActivity(storage = globalThis.localStorage) {
  storage?.removeItem?.(LAST_ACTIVITY_KEY);
}

/**
 * Milliseconds left before idle sign-out.
 * A missing stamp means a new sign-in, so the full window remains.
 * An existing stamp is never extended by a refresh.
 */
export function remainingSessionMs(lastActivityAt, now, timeoutMs) {
  if (!lastActivityAt) return timeoutMs;
  const left = timeoutMs - (now - lastActivityAt);
  return left > 0 ? left : 0;
}
