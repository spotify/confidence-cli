import { http, HttpResponse } from 'msw';
import { regionalUrl, TELEMETRY_PUBLISH_PATH } from '@spotify-confidence/shared-kernel';

export const eventsHandlers = (['EU', 'US'] as const).map((region) =>
  http.post(`${regionalUrl('events', region)}${TELEMETRY_PUBLISH_PATH}`, () =>
    HttpResponse.json({}),
  ),
);
