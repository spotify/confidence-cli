import { http, HttpResponse } from 'msw';
import {
  REGIONS,
  regionalUrl,
  type Region,
  type RestService,
} from '@spotify-confidence/shared-kernel';
import { server } from '../server.js';

export type { RestService };

export type RestRequest = {
  service: RestService;
  region: Region;
  method: string;
  path: string;
  params: Record<string, string>;
  body: unknown;
  authorization: string | null;
  userAgent: string | null;
};

export type RestReply = { status?: number; body?: unknown; headers?: Record<string, string> };

type Respond = (request: RestRequest) => RestReply | 'network-error';

const NOT_FOUND: RestReply = { status: 404, body: { code: 5, message: 'Not found' } };
const recorded: RestRequest[] = [];

export function restUrl(service: RestService, path: string, region: Region = 'EU'): string {
  return `${regionalUrl(service, region)}${path}`;
}

async function record(service: RestService, region: Region, request: Request) {
  const url = new URL(request.url);
  const text = await request.text();
  const received: RestRequest = {
    service,
    region,
    method: request.method,
    path: url.pathname,
    params: Object.fromEntries(url.searchParams),
    body: text ? JSON.parse(text) : undefined,
    authorization: request.headers.get('Authorization'),
    userAgent: request.headers.get('User-Agent'),
  };
  recorded.push(received);
  return received;
}

function reply(result: RestReply | 'network-error') {
  if (result === 'network-error') return HttpResponse.error();
  return HttpResponse.json(result.body ?? {}, { status: result.status, headers: result.headers });
}

function eachRegion(services: readonly RestService[], path: string) {
  return services.flatMap((service) =>
    REGIONS.map((region) => ({ service, region, url: restUrl(service, path, region) })),
  );
}

// Flags and IAM have default handlers of their own, so unrouted requests are recorded and passed on.
export const restRecorders = eachRegion(['flags', 'iam'], '/v1/*').map(({ service, region, url }) =>
  http.all(url, async ({ request }) => {
    await record(service, region, request);
  }),
);

export const restFallbacks = eachRegion(
  ['metrics', 'events', 'connectors', 'recording', 'insights'],
  '/v1/*',
).map(({ service, region, url }) =>
  http.all(url, async ({ request }) => {
    await record(service, region, request);
    return reply(NOT_FOUND);
  }),
);

function route(service: RestService, spec: string, respond: Respond): void {
  const [method, path] = spec.split(' ');
  const pattern = path.replaceAll(':', '\\:');
  server.use(
    ...eachRegion([service], pattern).map(({ region, url }) =>
      http.all(url, async ({ request }) => {
        if (request.method !== method) return;
        return reply(respond(await record(service, region, request)));
      }),
    ),
  );
}

export function restReturns(
  service: RestService,
  spec: string,
  result: RestReply | ((request: RestRequest) => RestReply),
): void {
  route(service, spec, typeof result === 'function' ? result : () => result);
}

export function restFails(service: RestService, spec: string): void {
  route(service, spec, () => 'network-error');
}

export function restRequests(service: RestService): RestRequest[] {
  return recorded.filter((request) => request.service === service);
}

export function resetRest(): void {
  recorded.length = 0;
}
