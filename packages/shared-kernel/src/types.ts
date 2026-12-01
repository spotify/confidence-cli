export type JsonObject = Record<string, unknown>;

export type IdeId = 'claude' | 'cursor' | 'codex' | 'grok';

export type OnboardingGoal = 'feature-flags' | 'session-recordings' | 'event-tracking';

export const REGIONS = ['EU', 'US'] as const;

export type Region = (typeof REGIONS)[number];

export type PluginScope = 'project' | 'local' | 'global';

export type ProviderId = 'eppo' | 'optimizely' | 'posthog' | 'statsig';

export type DetectedProvider = {
  id: ProviderId;
  name: string;
  skillName: string;
};

/** Contents of the persisted `credentials.json`. */
export type Credentials = {
  accessToken: string;
  refreshToken?: string;
  organization?: string;
};

export type AuthState = {
  status: 'idle' | 'pending' | 'authenticated' | 'failed';
  token?: string;
  refreshToken?: string;
  region?: Region;
  workspace?: string;
  error?: string;
};
