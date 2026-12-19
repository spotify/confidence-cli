import { buildTestJwt, deviceAuthorization } from '../../auth/index.js';
import {
  AUTH_DEVICE_CODE_PATH,
  AUTH_TOKEN_PATH,
  AUTH_USERINFO_PATH,
  COUNTRY_VALIDATE_PATH,
  JWT_CLAIMS,
  ONBOARDING_ACCOUNTS_PATH,
  MCP_SERVER_PATHS,
  TELEMETRY_PUBLISH_PATH,
} from '@spotify-confidence/shared-kernel';
import {
  mcpResponse,
  skillMarkdown,
  TELEMETRY_KEY_BODY,
  tokenBody,
} from '../../internal/responses.js';
import { buildMockEnv, TELEMETRY_KEY_PATH } from '../env.js';

/**
 * A running mock HTTP server that stubs every Confidence backend
 * endpoint the wizard calls during e2e tests.
 *
 * Supports `Symbol.dispose` for use with `using` in global setup.
 */
export type MockServer = {
  port: number;
  /** Full base URL including port (e.g. `http://127.0.0.1:12345`). */
  url: string;
  server: Bun.Server<undefined>;
  /** Environment variables pointing `CONFIDENCE_*` URLs at this server. */
  envVars: Record<string, string>;
  [Symbol.dispose](): void;
};

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

const json = (body: unknown, status = 200) => Response.json(body, { status });

/**
 * Starts a mock HTTP server on a random available port that stubs
 * the Confidence backend endpoints used during e2e tests.
 *
 * Endpoints handled:
 * - `POST /mcp/flags`, `POST /mcp/docs` — answers JSON-RPC, or `{ status: 'ok' }` to probes
 * - `GET /skills/:skill/SKILL.md` — returns placeholder skill content
 * - `POST .../agentTelemetryKey` — returns a test telemetry key
 * - `POST .../events:publish` — accepts and discards telemetry events
 * - Device authorization and polling, with approval on the second poll.
 * - `GET /userinfo` — returns a verified test email
 * - `GET /v1/country:validate`, `POST /v1/accounts` — sign-up is allowed and creates workspace `e2e`
 *
 * @returns A promise that resolves with a disposable {@link MockServer}.
 *
 * @example
 * ```ts
 * // In global-setup.ts
 * const server = await startMockServer();
 * Object.assign(process.env, server.envVars);
 * // teardown:
 * server[Symbol.dispose]();
 * ```
 */
export function startMockServer(): Promise<MockServer> {
  const mcpPaths: string[] = Object.values(MCP_SERVER_PATHS);
  // After sign-up creates `e2e`, the next approved sign-in picks it, as a user would.
  let justCreated = false;
  let signingUp = false;
  const devices = new Map<string, boolean>();

  function pollToken(form: URLSearchParams): Response {
    const code = form.get('device_code');
    if (!code || !devices.has(code)) return json({ error: 'expired_token' }, 400);
    if (!devices.get(code)) {
      devices.set(code, true);
      return json({ error: 'authorization_pending' }, 400);
    }
    devices.delete(code);
    // Signup's first sign-in is a personal account with no workspace yet.
    const workspace = signingUp ? undefined : justCreated ? 'accounts/e2e' : 'accounts/test';
    signingUp = false;
    justCreated = false;
    const claims = workspace ? { [JWT_CLAIMS.accountName]: workspace } : {};
    return json(tokenBody(buildTestJwt(claims)));
  }

  const server = Bun.serve({
    port: 0,
    hostname: '127.0.0.1',
    async fetch(req) {
      const { pathname } = new URL(req.url);
      const route = `${req.method} ${pathname}`;

      if (req.method === 'POST' && mcpPaths.includes(pathname)) {
        const reply = mcpResponse(parseJson(await req.text()), () => ({
          result: { content: [] },
        }));
        return reply === null ? new Response('', { status: 202 }) : json(reply);
      }

      if (req.method === 'GET' && pathname.startsWith('/skills/')) {
        const skill = pathname.replace('/skills/', '').replace('/SKILL.md', '');
        return new Response(skillMarkdown(skill), { headers: { 'Content-Type': 'text/plain' } });
      }

      if (route === `POST ${TELEMETRY_KEY_PATH}`) return json(TELEMETRY_KEY_BODY);
      if (route === `POST ${TELEMETRY_PUBLISH_PATH}`) return json({});
      if (route === `GET ${AUTH_USERINFO_PATH}`) {
        return json({ email: 'e2e@example.com', email_verified: true });
      }

      if (route === `GET ${COUNTRY_VALIDATE_PATH}`) {
        signingUp = true;
        return json({ allowed: true });
      }

      if (route === `POST ${ONBOARDING_ACCOUNTS_PATH}`) {
        const body = parseJson(await req.text()) as {
          account?: { displayName?: string };
        } | null;
        const displayName = body?.account?.displayName ?? '';
        justCreated = true;
        return json({ name: 'accounts/e2e', loginId: 'e2e', displayName });
      }

      if (route === `POST ${AUTH_DEVICE_CODE_PATH}`) {
        const deviceCode = crypto.randomUUID();
        devices.set(deviceCode, false);
        return json(deviceAuthorization({ device_code: deviceCode }));
      }

      if (route === `POST ${AUTH_TOKEN_PATH}`) {
        return pollToken(new URLSearchParams(await req.text()));
      }

      return json({ error: 'not found' }, 404);
    },
  });

  const url = server.url.origin;
  return Promise.resolve({
    port: server.port ?? 0,
    url,
    server,
    envVars: buildMockEnv(url),
    [Symbol.dispose]() {
      void server.stop(true);
    },
  });
}
