import { http, HttpResponse } from 'msw';
import { REGIONS, regionalUrl, type Region } from '@spotify-confidence/shared-kernel';

const SERVICES = ['metrics', 'events'] as const;
export type RestService = (typeof SERVICES)[number];

export type RestRequest = {
  service: RestService;
  region: Region;
  method: string;
  path: string;
  params: Record<string, string>;
  body: unknown;
  authorization: string | null;
};

export type RestReply = { status?: number; body?: unknown; headers?: Record<string, string> };

type Responder = (request: RestRequest) => RestReply | 'network-error';

const routes = new Map<string, Responder>();
const recorded: RestRequest[] = [];

export function restUrl(service: RestService, path: string, region: Region = 'EU'): string {
  return `${regionalUrl(service, region)}${path}`;
}

export const restHandlers = SERVICES.flatMap((service) =>
  REGIONS.map((region) =>
    http.all(restUrl(service, '/v1/*', region), async ({ request }) => {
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
      };
      recorded.push(received);

      const respond = routes.get(`${service} ${received.method} ${received.path}`);
      const reply = respond
        ? respond(received)
        : { status: 404, body: { code: 5, message: 'Not found' } };
      if (reply === 'network-error') return HttpResponse.error();
      return HttpResponse.json(reply.body ?? {}, { status: reply.status, headers: reply.headers });
    }),
  ),
);

export function restReturns(
  service: RestService,
  route: string,
  reply: RestReply | ((request: RestRequest) => RestReply),
): void {
  routes.set(`${service} ${route}`, typeof reply === 'function' ? reply : () => reply);
}

export function restFails(service: RestService, route: string): void {
  routes.set(`${service} ${route}`, () => 'network-error');
}

export function restRequests(service: RestService): RestRequest[] {
  return recorded.filter((request) => request.service === service);
}

export function resetRest(): void {
  routes.clear();
  recorded.length = 0;
}
