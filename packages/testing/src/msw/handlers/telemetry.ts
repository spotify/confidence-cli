import { http, HttpResponse } from 'msw';
import {
  regionalUrl,
  TELEMETRY_KEY_URL,
  TELEMETRY_PUBLISH_PATH,
  type Region,
} from '@spotify-confidence/shared-kernel';
import { TELEMETRY_KEY_BODY } from '../../internal/responses.js';

export const telemetryHandlers = [
  http.post(TELEMETRY_KEY_URL, () => HttpResponse.json(TELEMETRY_KEY_BODY)),
];

/**
 * Records every telemetry batch published to the given region.
 * Register `handler` with `server.use()` and read `bodies` afterwards.
 */
export function capturePublished(region: Region = 'EU') {
  const bodies: unknown[] = [];
  const handler = http.post(
    `${regionalUrl('events', region)}${TELEMETRY_PUBLISH_PATH}`,
    async ({ request }) => {
      bodies.push(await request.json());
      return HttpResponse.json({});
    },
  );
  return { bodies, handler };
}
