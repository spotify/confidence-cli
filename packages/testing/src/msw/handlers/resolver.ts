import { http, HttpResponse } from 'msw';
import {
  MODULE_CDN_URL,
  PROFILE_REGISTER_URL,
  RESOLVER_RAW_BASE_URL,
  RESOLVER_TAGS_API_URL,
} from '@spotify-confidence/shared-kernel';
import { server } from '../server.js';

export type ProfileRegistration = { profile: unknown; authorization: string | null };

const registrations: ProfileRegistration[] = [];

// By default no SDK has a release tag, so the CLI uses its bundled manifest, every
// registration succeeds and no module is on the CDN.
export const resolverHandlers = [
  http.get(`${RESOLVER_TAGS_API_URL}/*`, () => HttpResponse.json([])),
  http.get(`${RESOLVER_RAW_BASE_URL}/refs/tags/*`, () => new HttpResponse(null, { status: 404 })),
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

/** Publishes release tags `<prefix><version>` for an SDK. */
export function resolverTags(prefix: string, versions: string[]): void {
  server.use(
    http.get(`${RESOLVER_TAGS_API_URL}/${prefix}`, () =>
      HttpResponse.json(versions.map((v) => ({ ref: `refs/tags/${prefix}${v}` }))),
    ),
  );
}

/** Serves `manifest` as module-profiles.json at release tag `tag`. */
export function manifestAtTag(tag: string, manifest: Record<string, unknown>): void {
  server.use(
    http.get(`${RESOLVER_RAW_BASE_URL}/refs/tags/${tag}/module-profiles.json`, () =>
      HttpResponse.json(manifest),
    ),
  );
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
