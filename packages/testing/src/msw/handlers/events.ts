import { http, HttpResponse } from 'msw';
import { REGIONS, regionalUrl, TELEMETRY_PUBLISH_PATH } from '@spotify-confidence/shared-kernel';

export const eventsHandlers = REGIONS.map((region) =>
  http.post(`${regionalUrl('events', region)}${TELEMETRY_PUBLISH_PATH}`, () =>
    HttpResponse.json({}),
  ),
);
