import { http, HttpResponse } from 'msw';
import {
  regionalUrl,
  TELEMETRY_KEY_URL,
  TELEMETRY_PUBLISH_PATH,
  type Region,
} from '@spotify-confidence/shared-kernel';

export const telemetryHandlers = [
  http.post(TELEMETRY_KEY_URL, () => HttpResponse.json({ clientSecret: 'test-telemetry-key' })),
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
