export type JsonObject = Record<string, unknown>;

export type IdeId = 'claude' | 'cursor' | 'codex' | 'grok';

export type OnboardingGoal = 'feature-flags' | 'session-recordings' | 'event-tracking';

export const REGIONS = ['EU', 'US'] as const;

export type Region = (typeof REGIONS)[number];

export const REGION_LABELS: Record<Region, string> = {
  EU: 'Europe (EU)',
  US: 'United States (US)',
};

export type PluginScope = 'project' | 'local' | 'global';

export type ProviderId = 'eppo' | 'optimizely' | 'posthog' | 'statsig';

export type DetectedProvider = {
  id: ProviderId;
  name: string;
  skillName: string;
};

export type ApiClientCredentials = {
  clientId: string;
  clientSecret: string;
};

/** Contents of the persisted `credentials.json`. */
export type Credentials = {
  accessToken: string;
  refreshToken?: string;
  organization?: string;
  /** The Auth0 client that issued the tokens; a refresh token only works with its own client. */
  clientId?: string;
  /** Confidence IAM API client credentials used to mint fresh access tokens without a browser. */
  apiClient?: ApiClientCredentials;
  /** Set to `'device'` when the refresh token rotates via `onboarding.confidence.dev/v1/device:refresh`. */
  authSource?: 'device';
};

/** Browser auth flow: sign in to an existing account, or create a new one. */
export type AuthMode = 'signup' | 'login';

export type AuthState = {
  status: 'idle' | 'pending' | 'authenticated' | 'failed';
  token?: string;
  refreshToken?: string;
  region?: Region;
  workspace?: string;
  error?: string;
  /** Absent when an existing session was reused. */
  mode?: AuthMode;
};
