import { describe, it, expect, mock } from 'bun:test';
import {
  manifestAtTag,
  moduleCdnReplies,
  profileRegisterFails,
  profileRegistrations,
  resolverTagRequests,
  resolverTags,
  restReturns,
} from '@spotify-confidence/testing';
import { prepareAuthTokens } from '@spotify-confidence/testing/auth';

const mockCheckbox =
  mock<(config: { choices: { value: string; checked: boolean }[] }) => Promise<string[]>>();

mock.module('@inquirer/checkbox', () => ({
  default: (config: Parameters<typeof mockCheckbox>[0]) => mockCheckbox(config),
}));

const { BUNDLED_MODULE_PROFILES } = await import('@spotify-confidence/core');
const { captureOutput } = await import('../helpers/capture.js');
const { runCli: sut } = await import('../helpers/run-command.js');
const { simulateTTY } = await import('../helpers/simulate-tty.js');

const CREDENTIAL = 'clients/web/clientCredentials/c1';
const SECRET = 'abcdefghijklmnop';

function credentialExists(count = 1): void {
  restReturns('iam', `GET /v1/${CREDENTIAL}`, {
    body: { name: CREDENTIAL, clientSecret: { secret: SECRET } },
  });
  restReturns('iam', 'GET /v1/clients/web/credentials', {
    body: {
      clientCredentials: Array.from({ length: count }, (_, i) => ({
        name: `clients/web/clientCredentials/c${i + 1}`,
      })),
    },
  });
}

function telemetryShows(rates: Record<string, number>, client = 'clients/web'): void {
  const series = Object.entries(rates).map(([key, rate]) => {
    const [sdkId, version] = key.split('@');
    return {
      metric: [
        { key: 'client_id', value: client },
        { key: 'sdk_id', value: sdkId },
        ...(version ? [{ key: 'sdk_version', value: version }] : []),
      ],
      values: [{ timestamp: 1, value: String(rate) }],
    };
  });
  restReturns('graphql', 'POST /graphql', {
    body: { data: { rangeQuery: { data: { result: series } } } },
  });
}

/** Publishes `version` of every SDK with a manifest that matches the bundled mapping. */
function releasedAt(version = '1.0.0'): void {
  for (const { tagPrefix } of Object.values(BUNDLED_MODULE_PROFILES.sdks)) {
    resolverTags(String(tagPrefix), [version]);
    manifestAtTag(`${tagPrefix}${version}`, BUNDLED_MODULE_PROFILES);
  }
}

function prewarmArgs(...extra: string[]): string[] {
  return ['clients', 'credentials', 'prewarm', CREDENTIAL, ...extra];
}

describe('clients credentials prewarm', () => {
  it('registers the profiles of the given SDKs with the client secret', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    credentialExists();

    await sut([
      'clients',
      'credentials',
      'prewarm',
      CREDENTIAL,
      '--sdk',
      'java,go',
      '--sdk',
      'js',
      '--json',
    ]);

    expect(profileRegistrations()).toEqual([
      { profile: 'OPENFEATURE_MT_1', authorization: `ClientSecret ${SECRET}` },
      { profile: 'OPENFEATURE_ST_1', authorization: `ClientSecret ${SECRET}` },
    ]);
    expect(output.stdout).not.toContain(SECRET);
  });

  it('warms the profile telemetry shows when every SDK needs the same one', async () => {
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();
    credentialExists(2);
    releasedAt();
    telemetryShows({ SDK_ID_JAVA_LOCAL_PROVIDER: 3, SDK_ID_GO_LOCAL_PROVIDER: 1 });

    await sut(['clients', 'credentials', 'prewarm', CREDENTIAL, '--json']);

    expect(profileRegistrations().map((r) => r.profile)).toEqual(['OPENFEATURE_MT_1']);
  });

  it('counts telemetry labelled with the bare client id and ignores other clients', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();
    credentialExists(2);
    releasedAt();
    restReturns('graphql', 'POST /graphql', {
      body: {
        data: {
          rangeQuery: {
            data: {
              result: [
                {
                  metric: [
                    { key: 'client_id', value: 'web' },
                    { key: 'sdk_id', value: 'SDK_ID_JS_LOCAL_SERVER_PROVIDER' },
                  ],
                  values: [{ timestamp: 1, value: '5' }],
                },
                {
                  metric: [
                    { key: 'client_id', value: 'clients/other' },
                    { key: 'sdk_id', value: 'SDK_ID_JAVA_LOCAL_PROVIDER' },
                  ],
                  values: [{ timestamp: 1, value: '9' }],
                },
              ],
            },
          },
        },
      },
    });

    // Act
    await sut(['clients', 'credentials', 'prewarm', CREDENTIAL, '--json']);

    // Assert
    expect(profileRegistrations().map((r) => r.profile)).toEqual(['OPENFEATURE_ST_1']);
  });

  it('reports a telemetry error from the GraphQL gateway', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    credentialExists();
    restReturns('graphql', 'POST /graphql', {
      body: { data: { rangeQuery: { message: 'Permission denied' } } },
    });

    await sut(['clients', 'credentials', 'prewarm', CREDENTIAL, '--json']);

    expect(output.stderr).toContain('Could not read resolve telemetry: Permission denied');
    expect(process.exitCode).toBe(1);
  });

  it('uses the profile from the manifest at the SDK version telemetry reports', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();
    credentialExists();
    telemetryShows({ 'SDK_ID_JAVA_LOCAL_PROVIDER@2.0.0': 1 });
    resolverTags('openfeature-provider-java-v', ['2.0.0', '2.1.0-rc1']);
    manifestAtTag('openfeature-provider-java-v2.0.0', {
      version: 1,
      profiles: { OPENFEATURE_MT_2: { description: 'Multi-threaded host v2' } },
      sdks: { SDK_ID_JAVA_LOCAL_PROVIDER: { alias: 'java', profile: 'OPENFEATURE_MT_2' } },
    });

    // Act
    await sut(['clients', 'credentials', 'prewarm', CREDENTIAL, '--json']);

    // Assert
    expect(profileRegistrations().map((r) => r.profile)).toEqual(['OPENFEATURE_MT_2']);
  });

  it('warns about SDK versions that do not use module profiles', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    credentialExists();
    releasedAt();
    telemetryShows({ 'SDK_ID_JAVA_LOCAL_PROVIDER@3.0.0': 1, 'SDK_ID_GO_LOCAL_PROVIDER@1.0.0': 1 });
    resolverTags('openfeature-provider-java-v', ['3.0.0']);
    manifestAtTag('openfeature-provider-java-v3.0.0', { version: 1, profiles: {}, sdks: {} });

    // Act
    await sut(['clients', 'credentials', 'prewarm', CREDENTIAL, '--output', 'table']);

    // Assert
    expect(output.stderr).toContain("java 3.0.0 doesn't use module profiles");
    expect(profileRegistrations().map((r) => r.profile)).toEqual(['OPENFEATURE_MT_1']);
  });

  it('asks an agent to choose when the client has several credentials and mixed profiles', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    credentialExists(2);
    releasedAt();
    telemetryShows({ SDK_ID_JAVA_LOCAL_PROVIDER: 3, SDK_ID_JS_LOCAL_SERVER_PROVIDER: 1 });

    // Act
    await sut(['clients', 'credentials', 'prewarm', CREDENTIAL, '--json']);

    // Assert
    const result = JSON.parse(output.stdout).data;
    expect(result).toMatchObject({
      status: 'needs_input',
      reason: 'ambiguous_attribution',
      candidates: [
        { profile: 'OPENFEATURE_MT_1', sdks: ['java'], share: 0.75, suggested: true },
        { profile: 'OPENFEATURE_ST_1', sdks: ['js'], share: 0.25, suggested: true },
      ],
    });
    expect(process.exitCode).toBe(2);
    expect(profileRegistrations()).toEqual([]);
  });

  it('prompts a person to choose when there is no telemetry, with nothing preselected', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();
    using _tty = simulateTTY(true);
    credentialExists();
    telemetryShows({});
    mockCheckbox.mockResolvedValueOnce(['OPENFEATURE_ST_1']);

    // Act
    await sut(['clients', 'credentials', 'prewarm', CREDENTIAL, '--output', 'table']);

    // Assert
    const { choices } = mockCheckbox.mock.calls[0][0];
    expect(choices.map((c) => c.checked)).toEqual([false, false]);
    expect(profileRegistrations().map((r) => r.profile)).toEqual(['OPENFEATURE_ST_1']);
  });

  it('reports each profile and fails when one registration fails', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    credentialExists();
    profileRegisterFails('OPENFEATURE_ST_1', 403);

    await sut(['clients', 'credentials', 'prewarm', CREDENTIAL, '--sdk', 'java,js', '--json']);

    expect(JSON.parse(output.stdout).data.results).toEqual([
      { profile: 'OPENFEATURE_MT_1', status: 'registered' },
      {
        profile: 'OPENFEATURE_ST_1',
        status: 'failed',
        error: 'Profile registration failed (HTTP 403).',
      },
    ]);
    expect(process.exitCode).toBe(1);
  });

  it('reports a module as published with --wait once a new build replaces the old one', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    credentialExists();
    moduleCdnReplies([
      { published: true, etag: '"old"' },
      { published: true, etag: '"new"' },
    ]);

    await sut(prewarmArgs('--module-profile', 'OPENFEATURE_MT_1', '--wait', '--json'));

    expect(JSON.parse(output.stdout).data.results).toEqual([
      { profile: 'OPENFEATURE_MT_1', status: 'published' },
    ]);
  });

  it('reports a module as existing when the CDN cannot tell a new build apart', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    credentialExists();
    moduleCdnReplies([{ published: true }]);

    await sut(prewarmArgs('--module-profile', 'OPENFEATURE_MT_1', '--wait', '--json'));

    expect(JSON.parse(output.stdout).data.results).toMatchObject([
      { profile: 'OPENFEATURE_MT_1', status: 'exists' },
    ]);
    expect(process.exitCode).not.toBe(1);
  });

  it('asks before using a bundled guess for an SDK version it cannot check', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    credentialExists();
    telemetryShows({ 'SDK_ID_JAVA_LOCAL_PROVIDER@0.9.0': 1 });

    // Act
    await sut(prewarmArgs('--json'));

    // Assert
    expect(JSON.parse(output.stdout).data).toMatchObject({
      status: 'needs_input',
      reason: 'unverified_sdk',
      unverified: [{ sdk: 'java', version: '0.9.0', reason: 'unknown_version' }],
    });
    expect(process.exitCode).toBe(2);
    expect(profileRegistrations()).toEqual([]);
  });

  it('warns when --sdk falls back to the bundled profile', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    credentialExists();

    await sut(prewarmArgs('--sdk', 'java', '--json'));

    expect(output.stderr).toContain('Using the bundled profile for java');
    expect(profileRegistrations().map((r) => r.profile)).toEqual(['OPENFEATURE_MT_1']);
  });

  it('ignores an unknown SDK when the known SDKs settle the choice', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    credentialExists();
    releasedAt();
    telemetryShows({ SDK_ID_GO_LOCAL_PROVIDER: 5, SDK_ID_COBOL_PROVIDER: 1 });

    await sut(prewarmArgs('--json'));

    expect(output.stderr).toContain("Ignoring SDKs this CLI doesn't know: SDK_ID_COBOL_PROVIDER");
    expect(profileRegistrations().map((r) => r.profile)).toEqual(['OPENFEATURE_MT_1']);
  });

  it('ignores SDKs that resolved nothing in the window', async () => {
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();
    credentialExists(2);
    releasedAt();
    telemetryShows({ SDK_ID_JAVA_LOCAL_PROVIDER: 4, SDK_ID_JS_LOCAL_SERVER_PROVIDER: 0 });

    await sut(prewarmArgs('--json'));

    expect(profileRegistrations().map((r) => r.profile)).toEqual(['OPENFEATURE_MT_1']);
  });

  it('reports a credential without a secret as an error', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    restReturns('iam', `GET /v1/${CREDENTIAL}`, { body: { name: CREDENTIAL } });

    await sut(prewarmArgs('--sdk', 'java', '--json'));

    expect(output.stderr).toContain(`Credential ${CREDENTIAL} has no client secret.`);
    expect(process.exitCode).toBe(1);
  });

  it('checks the login before looking up SDK releases', async () => {
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();

    await sut(prewarmArgs('--sdk', 'java'));

    expect(output.stderr).toContain('Not logged in');
    expect(resolverTagRequests()).toEqual([]);
  });

  it('registers nothing with --dry-run', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();
    credentialExists();

    await sut([
      'clients',
      'credentials',
      'prewarm',
      CREDENTIAL,
      '--sdk',
      'python',
      '--dry-run',
      '--json',
    ]);

    expect(JSON.parse(output.stdout).data).toEqual({
      credential: CREDENTIAL,
      profiles: ['OPENFEATURE_ST_1'],
    });
    expect(profileRegistrations()).toEqual([]);
  });

  it('rejects an SDK the manifest does not know', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();

    await sut(['clients', 'credentials', 'prewarm', CREDENTIAL, '--sdk', 'cobol']);

    expect(output.stderr).toContain('Unknown SDK "cobol"');
    expect(process.exitCode).toBe(1);
  });

  it('rejects a name that is not a credential', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();

    await sut(['clients', 'credentials', 'prewarm', 'clients/web', '--sdk', 'java']);

    expect(output.stderr).toContain('clients/<id>/clientCredentials/<id>');
    expect(process.exitCode).toBe(1);
  });
});
