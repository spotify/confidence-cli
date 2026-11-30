import { http, HttpResponse } from 'msw';
import { regionalUrl } from '@spotify-confidence/shared-kernel';

const unknownFlag = { name: 'flags/unknown', flagId: 'unknown' };

export const flagsHandlers = (['EU', 'US'] as const).flatMap((region) => {
  const base = regionalUrl('flags', region);
  return [
    http.get(`${base}/v1/flags`, () => HttpResponse.json({ flags: [] })),
    http.get(`${base}/v1/flags/:flagId`, () => HttpResponse.json(unknownFlag)),
    http.patch(`${base}/v1/flags/:flagId`, () => HttpResponse.json(unknownFlag)),
    http.post(`${base}/v1/flags/:flagId\\:archive`, () =>
      HttpResponse.json({ name: 'flags/unknown', archived: true }),
    ),
  ];
});
