import { authHandlers } from './handlers/auth.js';
import { mcpHandlers } from './handlers/mcp.js';
import { telemetryHandlers } from './handlers/telemetry.js';
import { skillsHandlers } from './handlers/skills.js';
import { eventsHandlers } from './handlers/events.js';
import { flagsHandlers } from './handlers/flags.js';
import { onboardingHandlers } from './handlers/onboarding.js';
import { restFallbacks, restRecorders } from './handlers/rest.js';
import { resolverHandlers } from './handlers/resolver.js';

export const handlers = [
  ...restRecorders,
  ...authHandlers,
  ...mcpHandlers,
  ...telemetryHandlers,
  ...skillsHandlers,
  ...eventsHandlers,
  ...flagsHandlers,
  ...onboardingHandlers,
  ...resolverHandlers,
  ...restFallbacks,
];
