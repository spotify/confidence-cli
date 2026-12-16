import {
  authenticateWithDevice,
  detectInstalledPlugins,
  detectProviders,
  extractCodeChanges,
  extractRegion,
  extractWorkspace,
  getIntegration,
  installPlugin,
  isDirectoryEmpty,
  loadMcpPreference,
  loadValidToken,
  persistMcpPreference,
  runAllChecks,
  setConfigValue,
  updatePlugin,
  verifyMcpServer,
} from '@spotify-confidence/core';
import type { AuthState } from '@spotify-confidence/shared-kernel';

import type { WizardEffects } from './types.js';

function authState(token: string): AuthState {
  return {
    status: 'authenticated',
    token,
    region: extractRegion(token),
    workspace: extractWorkspace(token),
  };
}

function loadExistingAuth(profile?: string): AuthState | null {
  const { token } = loadValidToken(profile);
  return token ? authState(token) : null;
}

export const realEffects: WizardEffects = {
  checkSystem: runAllChecks,
  isProjectEmpty: isDirectoryEmpty,
  detectProviders,

  auth: {
    loadExisting: loadExistingAuth,
    login: (opts) => authenticateWithDevice(opts).then((result) => authState(result.accessToken)),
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
