const ALLOWED = new Set(['development', 'staging', 'production']);

/** Runtime label. Local .env.local uses development. Deployed functions use production. */
export function appEnvironment(): string {
  const value = String(process.env.APP_ENVIRONMENT || '').trim();
  return ALLOWED.has(value) ? value : 'development';
}
