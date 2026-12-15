import { http, HttpResponse } from 'msw';
import {
  MODULE_CDN_URL,
  MODULE_PROFILES_URL,
  PROFILE_REGISTER_URL,
} from '@spotify-confidence/shared-kernel';
import { server } from '../server.js';

export type ProfileRegistration = { profile: unknown; authorization: string | null };

const registrations: ProfileRegistration[] = [];

// By default the manifest isn't published yet, so the CLI uses its bundled copy, every
// registration succeeds and no module is on the CDN.
export const resolverHandlers = [
  http.get(MODULE_PROFILES_URL, () => new HttpResponse(null, { status: 404 })),
  http.post(PROFILE_REGISTER_URL, async ({ request }) => {
    const body = (await request.json()) as { profile?: unknown };
    registrations.push({
      profile: body.profile,
      authorization: request.headers.get('Authorization'),
    });
    return HttpResponse.json({});
  }),
  http.head(`${MODULE_CDN_URL}/modules/*`, () => new HttpResponse(null, { status: 404 })),
];

export function moduleProfilesReturns(manifest: Record<string, unknown>): void {
  server.use(http.get(MODULE_PROFILES_URL, () => HttpResponse.json(manifest)));
}

export function profileRegisterFails(profile: string, status: number): void {
  server.use(
    http.post(PROFILE_REGISTER_URL, async ({ request }) => {
      const body = (await request.clone().json()) as { profile?: unknown };
      if (body.profile !== profile) return undefined;
      return new HttpResponse(null, { status });
    }),
  );
}

export function modulesPublished(): void {
  server.use(
    http.head(`${MODULE_CDN_URL}/modules/*`, () => new HttpResponse(null, { status: 200 })),
  );
}

export function profileRegistrations(): ProfileRegistration[] {
  return [...registrations];
}

export function resetResolver(): void {
  registrations.length = 0;
}
