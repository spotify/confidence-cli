import { randomUUID } from 'node:crypto';
import { createServer, type Server } from 'node:http';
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
  server: Server;
  /** Environment variables pointing `CONFIDENCE_*` URLs at this server. */
  envVars: Record<string, string>;
  [Symbol.dispose](): void;
};

function parseJson(buffer: Buffer): unknown {
  try {
    return JSON.parse(buffer.toString('utf-8'));
  } catch {
    return null;
  }
}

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
  return new Promise((resolve, reject) => {
    // After sign-up creates `e2e`, the next approved sign-in picks it, as a user would.
    let justCreated = false;
    let signingUp = false;
    const devices = new Map<string, { approved: boolean; workspace: string | undefined }>();

    const server = createServer((req, res) => {
      const url = new URL(req.url ?? '/', `http://localhost`);
      const chunks: Buffer[] = [];

      req.on('data', (chunk: Buffer) => {
        chunks.push(chunk);
      });

      req.on('end', () => {
        res.setHeader('Content-Type', 'application/json');

        const mcpPaths: string[] = Object.values(MCP_SERVER_PATHS);
        if (req.method === 'POST' && mcpPaths.includes(url.pathname)) {
          const reply = mcpResponse(parseJson(Buffer.concat(chunks)), () => ({
            result: { content: [] },
          }));
          if (reply === null) res.statusCode = 202;
          res.end(reply === null ? '' : JSON.stringify(reply));
          return;
        }

        if (req.method === 'GET' && url.pathname.startsWith('/skills/')) {
          const skill = url.pathname.replace('/skills/', '').replace('/SKILL.md', '');
          res.setHeader('Content-Type', 'text/plain');
          res.end(skillMarkdown(skill));
          return;
        }

        if (req.method === 'POST' && url.pathname === TELEMETRY_KEY_PATH) {
          res.end(JSON.stringify(TELEMETRY_KEY_BODY));
          return;
        }

        if (req.method === 'POST' && url.pathname === TELEMETRY_PUBLISH_PATH) {
          res.end(JSON.stringify({}));
          return;
        }

        if (req.method === 'GET' && url.pathname === AUTH_USERINFO_PATH) {
          res.end(JSON.stringify({ email: 'e2e@example.com', email_verified: true }));
          return;
        }

        if (req.method === 'GET' && url.pathname === COUNTRY_VALIDATE_PATH) {
          signingUp = true;
          res.end(JSON.stringify({ allowed: true }));
          return;
        }

        if (req.method === 'POST' && url.pathname === ONBOARDING_ACCOUNTS_PATH) {
          const body = parseJson(Buffer.concat(chunks)) as {
            account?: { displayName?: string };
          } | null;
          const displayName = body?.account?.displayName ?? '';
          justCreated = true;
          res.end(JSON.stringify({ name: 'accounts/e2e', loginId: 'e2e', displayName }));
          return;
        }

        if (req.method === 'POST' && url.pathname === AUTH_DEVICE_CODE_PATH) {
          const deviceCode = randomUUID();
          // Signup's first sign-in is a personal account with no workspace yet.
          const workspace = signingUp ? undefined : justCreated ? 'accounts/e2e' : 'accounts/test';
          signingUp = false;
          justCreated = false;
          devices.set(deviceCode, { approved: false, workspace });
          res.end(JSON.stringify(deviceAuthorization({ device_code: deviceCode })));
          return;
        }

        if (req.method === 'POST' && url.pathname === AUTH_TOKEN_PATH) {
          const code = new URLSearchParams(Buffer.concat(chunks).toString()).get('device_code');
          const entry = code ? devices.get(code) : undefined;
          if (!code || !entry) {
            res.statusCode = 400;
            res.end(JSON.stringify({ error: 'expired_token' }));
          } else if (!entry.approved) {
            entry.approved = true;
            res.statusCode = 400;
            res.end(JSON.stringify({ error: 'authorization_pending' }));
          } else {
            devices.delete(code);
            const claims = entry.workspace ? { [JWT_CLAIMS.accountName]: entry.workspace } : {};
            res.end(JSON.stringify(tokenBody(buildTestJwt(claims))));
          }
          return;
        }

        res.statusCode = 404;
        res.end(JSON.stringify({ error: 'not found' }));
      });
    });

    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (!addr || typeof addr === 'string') {
        reject(new Error('Failed to get server address'));
        return;
      }

      const port = addr.port;
      const url = `http://127.0.0.1:${port}`;

      resolve({
        port,
        url,
        server,
        envVars: buildMockEnv(url),
        [Symbol.dispose]() {
          server.close();
        },
      });
    });

    server.on('error', reject);
  });
}
