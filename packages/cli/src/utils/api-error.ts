import type { ApiFailure } from '@spotify-confidence/core';
import { markFailed } from '@output/index.js';

export function printApiError(failure: ApiFailure): void {
  const message = failure.error.message
    .replace(/Bearer\s+\S+/giu, 'Bearer [redacted]')
    .replace(/[\p{Cc}\p{Cf}]/gu, ' ')
    .trim();
  markFailed(message || `API request failed (HTTP ${failure.status}).`);
}
