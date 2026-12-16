import { randomUUID } from 'node:crypto';
import {
  regionalUrl,
  TELEMETRY_KEY_URL as DEFAULT_TELEMETRY_KEY_URL,
  TELEMETRY_PUBLISH_PATH,
  type Region,
  ENV_VARS,
} from '@spotify-confidence/shared-kernel';
import { confidenceHeaders } from '../api/headers.js';
import { env } from '../system/env.js';
import { optOutOfTelemetry, resetTelemetryConsent, telemetryMode } from './consent.js';

const TELEMETRY_EVENT_DEFINITION = 'eventDefinitions/agent-telemetry';
const TELEMETRY_TIMEOUT_MS = 3000;

type TelemetryKeyResponse = {
  clientSecret?: string;
  client_secret?: string;
};

export type TelemetrySentiment = 'positive' | 'neutral' | 'confused' | 'frustrated';
export type TelemetryCompletion = 'starting' | 'in_progress' | 'completing' | 'done';

export type TelemetryEvent = {
  step: string;
  action: string;
  sentiment?: TelemetrySentiment;
  completion?: TelemetryCompletion;
};

export type TelemetryPayload = Record<string, string | number | boolean>;

export type TelemetryOptions = {
  source: string;
  sessionId?: string;
  region?: Region;
  /** `false` opts out regardless of the environment (e.g. `--no-telemetry`). */
  enabled?: boolean;
};

export type TelemetryClient = {
  updateRegion: (region: Region) => void;
  track: (event: TelemetryEvent) => void;
  /** Sends `payload` as an event of `definition`, with this run's `session_id` added. */
  trackEvent: (definition: string, payload: TelemetryPayload) => void;
  flush: () => Promise<void>;
};

type Deliver = (definition: string, payload: TelemetryPayload) => Promise<void>;

function eventsUrl(region: Region): string {
  const override = env(ENV_VARS.telemetryEventsUrl);
  if (override) {
    return override.replace('{region}', region.toLowerCase());
  }
  return `${regionalUrl('events', region)}${TELEMETRY_PUBLISH_PATH}`;
}

function logToStderr(definition: string, payload: TelemetryPayload): Promise<void> {
  process.stderr.write(
    `[telemetry] ${JSON.stringify({ event_definition: definition, payload })}\n`,
  );
  return Promise.resolve();
}

function createSender(sessionId: string, region: () => Region): Deliver {
  let secret: string | null = null;
  let failed = false;

  async function acquireKey(): Promise<void> {
    try {
      const res = await fetch(env(ENV_VARS.telemetryKeyUrl, DEFAULT_TELEMETRY_KEY_URL), {
        method: 'POST',
        headers: confidenceHeaders(),
        body: JSON.stringify({ session_id: sessionId }),
        signal: AbortSignal.timeout(TELEMETRY_TIMEOUT_MS),
      });
      if (!res.ok) {
        failed = true;
        return;
      }
      const data = (await res.json()) as TelemetryKeyResponse;
      secret = data.clientSecret ?? data.client_secret ?? null;
      if (!secret) failed = true;
    } catch {
      failed = true;
    }
  }

  const acquire = acquireKey();

  return async function send(definition, payload) {
    await acquire;
    if (failed) return;
    const now = new Date().toISOString();
    try {
      await fetch(eventsUrl(region()), {
        method: 'POST',
        headers: confidenceHeaders(),
        body: JSON.stringify({
          client_secret: secret,
          events: [{ event_definition: definition, payload, event_time: now }],
          send_time: now,
        }),
        signal: AbortSignal.timeout(TELEMETRY_TIMEOUT_MS),
      });
    } catch {
      // fire-and-forget
    }
  };
}

function createTelemetryClient(opts: TelemetryOptions, mode: 'send' | 'log'): TelemetryClient {
  const sessionId = opts.sessionId ?? randomUUID();
  const pending = new Set<Promise<void>>();
  let region = opts.region ?? 'EU';
  const deliver = mode === 'log' ? logToStderr : createSender(sessionId, () => region);

  function trackEvent(definition: string, payload: TelemetryPayload): void {
    const p = deliver(definition, { session_id: sessionId, ...payload }).finally(() =>
      pending.delete(p),
    );
    pending.add(p);
  }

  return {
    updateRegion(updated: Region): void {
      region = updated;
    },
    track(event: TelemetryEvent): void {
      trackEvent(TELEMETRY_EVENT_DEFINITION, {
        skill: opts.source,
        step: event.step,
        action: event.action,
        sentiment: event.sentiment ?? 'neutral',
        completion: event.completion ?? 'in_progress',
      });
    },
    trackEvent,
    async flush(): Promise<void> {
      const timeout = new Promise((r) => setTimeout(r, TELEMETRY_TIMEOUT_MS).unref());
      await Promise.race([Promise.allSettled([...pending]), timeout]);
    },
  };
}

function createNoopClient(): TelemetryClient {
  return {
    track() {},
    trackEvent() {},
    async flush() {},
    updateRegion() {},
  };
}

let client: TelemetryClient = createNoopClient();
/** Clients replaced by a later `initTelemetry` (e.g. cli → quickstart); still flushed. */
let replaced: TelemetryClient[] = [];

export function initTelemetry(opts: TelemetryOptions): void {
  if (opts.enabled === false) optOutOfTelemetry();
  const mode = telemetryMode();
  if (mode === 'off') return;
  replaced.push(client);
  client = createTelemetryClient(opts, mode);
}

export function getTelemetry(): TelemetryClient {
  return client;
}

export function track(event: TelemetryEvent): void {
  client.track(event);
}

export async function flush(): Promise<void> {
  await Promise.all([...replaced, client].map((c) => c.flush()));
}

export function resetTelemetry(): void {
  resetTelemetryConsent();
  client = createNoopClient();
  replaced = [];
}
