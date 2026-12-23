import { createConfigDir } from '@spotify-confidence/testing/scaffold';
import {
  saveTelemetryPreference,
  telemetryStatus,
  optOutOfTelemetry,
  resetTelemetryConsent,
} from '@telemetry/consent.js';

let config: ReturnType<typeof createConfigDir>;

beforeEach(() => {
  config = createConfigDir();
  vi.stubEnv('NODE_ENV', 'production');
  vi.stubEnv('CI', '');
  vi.stubEnv('DO_NOT_TRACK', undefined);
  vi.stubEnv('CONFIDENCE_TELEMETRY', undefined);
});

afterEach(() => {
  resetTelemetryConsent();
  vi.unstubAllEnvs();
  config[Symbol.dispose]();
});

describe('telemetryStatus', () => {
  it('is on by default', () => {
    expect(telemetryStatus()).toEqual({ enabled: true, reason: 'default' });
  });

  it('is off when DO_NOT_TRACK is set, even if CONFIDENCE_TELEMETRY turns it on', () => {
    vi.stubEnv('DO_NOT_TRACK', '1');
    vi.stubEnv('CONFIDENCE_TELEMETRY', 'true');

    expect(telemetryStatus()).toEqual({ enabled: false, reason: 'do-not-track' });
  });

  it.each(['0', 'false', ''])('ignores DO_NOT_TRACK=%j', (value) => {
    vi.stubEnv('DO_NOT_TRACK', value);

    expect(telemetryStatus().enabled).toBe(true);
  });

  it('is off after --no-telemetry, even if CONFIDENCE_TELEMETRY turns it on', () => {
    vi.stubEnv('CONFIDENCE_TELEMETRY', 'true');
    optOutOfTelemetry();

    expect(telemetryStatus()).toEqual({ enabled: false, reason: 'flag' });
  });

  it('follows the saved setting on later runs', () => {
    saveTelemetryPreference(false);

    expect(telemetryStatus()).toEqual({ enabled: false, reason: 'saved-setting' });
  });

  it('lets CONFIDENCE_TELEMETRY override the saved setting', () => {
    saveTelemetryPreference(false);
    vi.stubEnv('CONFIDENCE_TELEMETRY', 'true');

    expect(telemetryStatus()).toEqual({ enabled: true, reason: 'environment' });
  });

  it('is off in CI', () => {
    vi.stubEnv('CI', 'true');

    expect(telemetryStatus()).toEqual({ enabled: false, reason: 'ci' });
  });

  it('follows a saved choice in CI', () => {
    vi.stubEnv('CI', 'true');
    saveTelemetryPreference(true);

    expect(telemetryStatus()).toEqual({ enabled: true, reason: 'saved-setting' });
  });
});
