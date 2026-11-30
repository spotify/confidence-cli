export type JsonObject = Record<string, unknown>;

export type IdeId = 'claude' | 'cursor' | 'codex';

export type OnboardingGoal = 'feature-flags' | 'session-recordings' | 'event-tracking';

export type PluginScope = 'project' | 'local' | 'global';

export type ProviderId = 'eppo' | 'optimizely' | 'posthog' | 'statsig';

export type DetectedProvider = {
  id: ProviderId;
  name: string;
  skillName: string;
};

/** Browser auth flow: sign in to an existing account, or create a new one. */
export type AuthMode = 'signup' | 'login';

export type AuthState = {
  status: 'idle' | 'pending' | 'authenticated' | 'failed';
  token?: string;
  refreshToken?: string;
  region?: 'EU' | 'US';
  workspace?: string;
  error?: string;
  mode?: AuthMode;
};
