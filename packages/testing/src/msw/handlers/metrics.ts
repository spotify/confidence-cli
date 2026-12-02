import { http, HttpResponse } from 'msw';
import { REGIONS, regionalUrl, type Region } from '@spotify-confidence/shared-kernel';

export type MetricsRequest = {
  region: Region;
  method: string;
  path: string;
  params: Record<string, string>;
  body: unknown;
  authorization: string | null;
};

export type MetricsReply = { status?: number; body?: unknown; headers?: Record<string, string> };

type Responder = (request: MetricsRequest) => MetricsReply | 'network-error';

const routes = new Map<string, Responder>();
const recorded: MetricsRequest[] = [];

export function metricsUrl(path: string, region: Region = 'EU'): string {
  return `${regionalUrl('metrics', region)}${path}`;
}

export const metricsHandlers = REGIONS.map((region) =>
  http.all(metricsUrl('/v1/*', region), async ({ request }) => {
    const url = new URL(request.url);
    const text = await request.text();
    const received: MetricsRequest = {
      region,
      method: request.method,
      path: url.pathname,
      params: Object.fromEntries(url.searchParams),
      body: text ? JSON.parse(text) : undefined,
      authorization: request.headers.get('Authorization'),
    };
    recorded.push(received);

    const respond = routes.get(`${received.method} ${received.path}`);
    const reply = respond
      ? respond(received)
      : { status: 404, body: { code: 5, message: 'Not found' } };
    if (reply === 'network-error') return HttpResponse.error();
    return HttpResponse.json(reply.body ?? {}, { status: reply.status, headers: reply.headers });
  }),
);

export function metricsReturns(
  route: string,
  reply: MetricsReply | ((request: MetricsRequest) => MetricsReply),
): void {
  routes.set(route, typeof reply === 'function' ? reply : () => reply);
}

export function metricsFails(route: string): void {
  routes.set(route, () => 'network-error');
}

export function metricsRequests(): readonly MetricsRequest[] {
  return recorded;
}

export function resetMetrics(): void {
  routes.clear();
  recorded.length = 0;
}
