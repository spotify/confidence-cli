import {
  type AuthResult,
  authenticate,
  createAccount,
  detectInstalledPlugins,
  detectProviders,
  extractCodeChanges,
  extractRegion,
  extractWorkspace,
  fetchUserEmail,
  getIntegration,
  installPlugin,
  isDirectoryEmpty,
  isLoginIdAvailable,
  loadMcpPreference,
  loadValidToken,
  persistMcpPreference,
  refreshAccessToken,
  runAllChecks,
  setConfigValue,
  updatePlugin,
  verifyMcpServer,
} from '@spotify-confidence/core';
import type { AuthState } from '@spotify-confidence/shared-kernel';

import type { WizardEffects } from './types.js';

function toAuthState(result: AuthResult): AuthState {
  return {
    status: 'authenticated',
    token: result.accessToken,
    refreshToken: result.refreshToken,
    region: result.region,
    workspace: result.workspace,
  };
}

function loadExistingAuth(): AuthState | null {
  const { token } = loadValidToken();
  if (!token) return null;
  return {
    status: 'authenticated',
    token,
    region: extractRegion(token),
    workspace: extractWorkspace(token),
  };
}

export const realEffects: WizardEffects = {
  checkSystem: runAllChecks,
  isProjectEmpty: isDirectoryEmpty,
  detectProviders,

  auth: {
    loadExisting: loadExistingAuth,
    login: (mode, signal) => authenticate({ mode, signal }).then(toAuthState),
    refresh: () => refreshAccessToken().then(toAuthState),
    email: fetchUserEmail,
    loginToWorkspace: (organization, signal) =>
      authenticate({ mode: 'login', organization, signal }).then(toAuthState),
  },

  accounts: {
    isLoginIdAvailable,
    create: createAccount,
  },

  plugins: {
    detect: detectInstalledPlugins,
    async install({ ide, projectDir, update }) {
      await getIntegration(ide).prepare();
      await (update ? updatePlugin : installPlugin)(ide, projectDir);
    },
    rememberIde(ide) {
      try {
        setConfigValue('ide', ide);
      } catch {
        // Remembering the IDE is a convenience; failing to persist it is not an error.
      }
    },
  },

  mcp: {
    async detect(ide, projectDir) {
      const statuses = await getIntegration(ide).detectMcpStatuses(projectDir);
      return { statuses, preference: loadMcpPreference() };
    },
    register: (ide, opts) => getIntegration(ide).connectMcpServer(opts),
    verify: (name, token) => verifyMcpServer(name, { authToken: token }),
    savePreference: persistMcpPreference,
  },

  onboarding: {
    run(input, callbacks, signal) {
      if (!input.isEmptyProject) callbacks.onStatus(`Framework: ${input.framework}`);
      callbacks.onStatus(
        input.isEmptyProject ? 'Integrating Confidence SDK...' : 'Analyzing project...',
      );

      const child = getIntegration(input.ide).runOnboarding(
        { prompt: input.prompt, projectDir: input.projectDir, token: input.token },
        {
          onStatus: callbacks.onStatus,
          onStdout: callbacks.onStdout,
          onStderr: callbacks.onStderr,
          onError: callbacks.onError,
          onComplete(lines) {
            callbacks.onComplete({
              codeChanges: extractCodeChanges(lines),
              lineCount: lines.length,
            });
          },
        },
      );

      signal.addEventListener('abort', () => child?.kill(), { once: true });
    },
  },
};
