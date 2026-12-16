import { createHash } from 'node:crypto';
import { MODULE_CDN_URL, PROFILE_REGISTER_URL } from '@spotify-confidence/shared-kernel';
import { apiFailure } from '../api/client.js';
import type { ApiResponse } from '../api/types.js';
import { userAgent } from '../system/client-info.js';
import { isTelemetryEnabled } from '../telemetry/consent.js';

const REQUEST_TIMEOUT_MS = 10_000;

/** The CDN path the SDKs fetch a credential's module from, as in confidence-resolver. */
export function moduleUrl(clientSecret: string, profile: string): string {
  const hash = createHash('sha256').update(clientSecret).digest('hex');
  return `${MODULE_CDN_URL}/modules/${hash}/${profile.toLowerCase()}.wasm.enc`;
}

/** Asks the resolver to start building `profile` modules for the credential. */
export async function registerModuleProfile(
  clientSecret: string,
  profile: string,
): Promise<ApiResponse<void>> {
  try {
    const res = await fetch(PROFILE_REGISTER_URL, {
      method: 'POST',
      headers: {
        Authorization: `ClientSecret ${clientSecret}`,
        'Content-Type': 'application/json',
        'User-Agent': userAgent({ usage: isTelemetryEnabled() }),
      },
      body: JSON.stringify({ profile }),
      // The secret is in a header, so never follow a redirect elsewhere.
      redirect: 'error',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    return res.ok
      ? { ok: true, data: undefined }
      : apiFailure(`Profile registration failed (HTTP ${res.status}).`);
  } catch {
    // Error messages may echo request details, so they are not passed on.
    return apiFailure('Profile registration request failed.');
  }
}

/**
 * Whether the CDN serves the credential's module for `profile`, and a validator (ETag, else
 * Last-Modified) that changes when a new build is published.
 */
export type ModuleState = { published: boolean; validator?: string };

export async function moduleState(clientSecret: string, profile: string): Promise<ModuleState> {
  try {
    const res = await fetch(moduleUrl(clientSecret, profile), {
      method: 'HEAD',
      redirect: 'error',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!res.ok) return { published: false };
    const validator = res.headers.get('etag') ?? res.headers.get('last-modified') ?? undefined;
    return validator ? { published: true, validator } : { published: true };
  } catch {
    return { published: false };
  }
}
