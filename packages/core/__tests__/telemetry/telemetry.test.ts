import { http, HttpResponse } from 'msw';
import { TELEMETRY_KEY_URL } from '@spotify-confidence/shared-kernel';
import { capturePublished, server } from '@spotify-confidence/testing';
import { flush, initTelemetry, getTelemetry, resetTelemetry } from '@telemetry/telemetry.js';

type PublishedBody = { events: [{ payload: Record<string, string> }] };

beforeEach(() => {
  vi.stubEnv('CONFIDENCE_TELEMETRY', 'true');
});

afterEach(() => {
  resetTelemetry();
  vi.unstubAllEnvs();
});

describe('when telemetry is initialized', () => {
  it('acquires a key and publishes events', async () => {
    // Arrange
    const eu = capturePublished('EU');
    server.use(
      http.post(TELEMETRY_KEY_URL, async ({ request }) => {
        expect(await request.json()).toEqual({ session_id: 'test-session-id' });
        return HttpResponse.json({ clientSecret: 'acquired-key' });
      }),
      eu.handler,
    );
    initTelemetry({ source: 'test', sessionId: 'test-session-id' });
    const sut = getTelemetry();

    // Act
    sut.track({ step: 'welcome.menu', action: 'start' });

    // Assert
    await vi.waitFor(() => expect(eu.bodies).toHaveLength(1));
    expect(eu.bodies[0]).toMatchObject({
      client_secret: 'acquired-key',
      events: [
        {
          event_definition: 'eventDefinitions/agent-telemetry',
          payload: {
            session_id: 'test-session-id',
            skill: 'test',
            step: 'welcome.menu',
            action: 'start',
            sentiment: 'neutral',
            completion: 'in_progress',
          },
        },
      ],
    });
  });

  it('sends events to the correct regional endpoint after updateRegion', async () => {
    // Arrange
    const eu = capturePublished('EU');
    const us = capturePublished('US');
    server.use(eu.handler, us.handler);
    initTelemetry({ source: 'test', sessionId: 'region-test' });
    const sut = getTelemetry();
    sut.track({ step: 'warmup', action: 'init' });
    await vi.waitFor(() => expect(eu.bodies).toHaveLength(1));

    // Act
    sut.updateRegion('US');
    sut.track({ step: 'authenticate.result', action: 'completed' });

    // Assert
    await vi.waitFor(() => expect(us.bodies).toHaveLength(1));
  });

  it('uses explicit sentiment and completion when provided', async () => {
    const eu = capturePublished('EU');
    server.use(eu.handler);
    initTelemetry({ source: 'test', sessionId: 'explicit-test' });

    getTelemetry().track({
      step: 'done.action',
      action: 'exit',
      sentiment: 'positive',
      completion: 'done',
    });

    await vi.waitFor(() => expect(eu.bodies).toHaveLength(1));
    const { payload } = (eu.bodies[0] as PublishedBody).events[0];
    expect(payload.sentiment).toBe('positive');
    expect(payload.completion).toBe('done');
  });
});

describe('when an event is published', () => {
  it('describes the environment without identifying the person or machine', async () => {
    const eu = capturePublished('EU');
    server.use(eu.handler);
    initTelemetry({ source: 'test', sessionId: 'environment-test' });

    getTelemetry().track({ step: 'flags.list', action: 'invoked' });

    await vi.waitFor(() => expect(eu.bodies).toHaveLength(1));
    const { payload } = (eu.bodies[0] as PublishedBody).events[0];
    expect(Object.keys(payload).sort()).toEqual([
      'action',
      'agent',
      'arch',
      'ci',
      'client',
      'client_version',
      'completion',
      'interactive',
      'node_version',
      'platform',
      'sentiment',
      'session_id',
      'skill',
      'step',
    ]);
    expect(payload).toMatchObject({
      platform: process.platform,
      node_version: process.versions.node,
    });
  });

  it('sends a result with its duration and error category', async () => {
    const eu = capturePublished('EU');
    server.use(eu.handler);
    initTelemetry({ source: 'test', sessionId: 'result-test' });

    getTelemetry().track({
      step: 'flags.create',
      action: 'failed',
      durationS: 1.23456,
      error: 'ApiError',
    });

    await vi.waitFor(() => expect(eu.bodies).toHaveLength(1));
    const { payload } = (eu.bodies[0] as PublishedBody).events[0];
    expect(payload).toMatchObject({ step_duration_s: '1.235', errors: 'ApiError' });
  });
});

describe('when telemetry is initialized again (cli launching quickstart)', () => {
  it('flushes events tracked by the earlier client too', async () => {
    // Arrange
    const eu = capturePublished('EU');
    server.use(
      http.post(TELEMETRY_KEY_URL, async ({ request }) => {
        const { session_id } = (await request.json()) as { session_id: string };
        if (session_id === 'cli-session') await new Promise((r) => setTimeout(r, 50));
        return HttpResponse.json({ clientSecret: 'key' });
      }),
      eu.handler,
    );
    initTelemetry({ source: 'cli', sessionId: 'cli-session' });
    getTelemetry().track({ step: 'quickstart', action: 'invoked' });
    initTelemetry({ source: 'wizard', sessionId: 'wizard-session' });
    getTelemetry().track({ step: 'welcome', action: 'start' });

    // Act
    await flush();

    // Assert
    const sources = (eu.bodies as PublishedBody[]).map((b) => b.events[0].payload.skill);
    expect(sources.sort()).toEqual(['cli', 'wizard']);
  });
});

describe('when key acquisition fails', () => {
  it('drops all events', async () => {
    // Arrange
    let keyRequested = false;
    const eu = capturePublished('EU');
    server.use(
      http.post(TELEMETRY_KEY_URL, () => {
        keyRequested = true;
        return HttpResponse.json({ error: 'forbidden' }, { status: 403 });
      }),
      eu.handler,
    );
    initTelemetry({ source: 'test', sessionId: 'fail-test' });
    const sut = getTelemetry();

    // Act
    sut.track({ step: 'welcome.menu', action: 'start' });
    sut.track({ step: 'system-check.result', action: 'passed' });

    // Assert
    await flush();
    expect(keyRequested).toBe(true);
    expect(eu.bodies).toHaveLength(0);
  });
});
