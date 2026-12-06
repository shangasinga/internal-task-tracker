import { defineSecret } from 'firebase-functions/params';

/**
 * Secret Manager bindings (README §11.1).
 * Zapier destination URLs stay server-side only — never in client/Vite bundles.
 */
export const formIngestionSecret = defineSecret('FORM_INGESTION_SECRET');
export const zapCallbackSecret = defineSecret('ZAP_CALLBACK_SECRET');
export const cloudinaryApiSecret = defineSecret('CLOUDINARY_API_SECRET');

/** Bound in zapierCallback; process.env is the emulator/local fallback. */
export function readCallbackSecret(): string {
  return readSecret(zapCallbackSecret, 'ZAP_CALLBACK_SECRET');
}

/** Prefer bound secret; fall back to process.env for emulator/local. */
export function readSecret(
  binding: { value: () => string },
  envKey: string
): string {
  try {
    const v = binding.value();
    if (v) return v;
  } catch {
    // Secret not bound in this runtime (e.g. unit/local without Secret Manager).
  }
  return process.env[envKey] || '';
}

/** Destination URL placeholders — resolved only inside Cloud Functions. */
export const ZAP_DESTINATION_ENV_KEYS = {
  confirmation: 'ZAP_CONFIRMATION_URL',
  assignment: 'ZAP_ASSIGNMENT_URL',
  sla: 'ZAP_SLA_URL',
  follow_up: 'ZAP_FOLLOW_UP_URL',
  digest: 'ZAP_DIGEST_URL',
  requester_status: 'ZAP_REQUESTER_STATUS_URL',
} as const;

export function zapDestinationUrl(
  destination: keyof typeof ZAP_DESTINATION_ENV_KEYS
): string {
  return process.env[ZAP_DESTINATION_ENV_KEYS[destination]] || '';
}
