import {
  authenticateWithDevice,
  detectInstalledPlugins,
  detectProviders,
  extractCodeChanges,
  extractRegion,
  extractWorkspace,
  fetchUserInfo,
  getIntegration,
  extractAccountName,
  keepDeviceSession,
  createWorkspace,
  signInToWorkspace,
  startSignup,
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

function loadExistingAuth(profile?: string): AuthState | null {
  const { token } = loadValidToken(profile);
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
    isCurrent: (token, profile) => loadValidToken(profile).token === token,
    async login(opts) {
      const { accessToken, region, workspace } = await authenticateWithDevice(opts);
      return { status: 'authenticated', token: accessToken, region, workspace };
    },
  },

  signup: {
    start: startSignup,
    userInfo: fetchUserInfo,
    existingWorkspace: extractAccountName,
    signInToExisting(token, profile) {
      const { accessToken, region, workspace } = keepDeviceSession(token, profile);
      return { status: 'authenticated', token: accessToken, region, workspace };
    },
    create: createWorkspace,
    async signIn(account, opts) {
      const { accessToken, region, workspace } = await signInToWorkspace(account, opts);
      return { status: 'authenticated', token: accessToken, region, workspace };
    },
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
