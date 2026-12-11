import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  type McpServer,
  type McpServerName,
  type McpServerStatus,
  MCP_SERVER_NAMES,
  allServersInstalled,
  getIntegration,
  getMcpServer,
  getMcpServers,
} from '@spotify-confidence/core';
import { useLogger } from '../../hooks/useLog.js';
import { useUnmountSignal } from '../../hooks/useUnmountSignal.js';
import { useWizardEffects } from '../../hooks/useWizardEffects.js';
import { ideOrDefault } from '../../lib/ide-config.js';
import { failed } from '../../lib/log-messages.js';
import { ScreenId } from '../../lib/session.js';
import { useSession, $session, store } from '../../store.js';
import { mcpDetected, mcpRegistered } from './log-messages.js';

export type McpPhase =
  'detecting' | 'already-connected' | 'ask-install' | 'connecting' | 'connected' | 'skipped';

export type McpConnectState = {
  phase: McpPhase;
  serverStatuses: Record<string, McpServerStatus>;
  available: McpServer[];
  connectedNames: string[];
  /** How to sign in to the servers in the chosen IDE, which runs the sign-in itself. */
  signInHint: string;
  connect: (value: string) => void;
  skip: () => void;
};

type Statuses = Partial<Record<McpServerName, McpServerStatus>>;

export function useMcpConnect(): McpConnectState {
  const effects = useWizardEffects();
  const unmounted = useUnmountSignal();
  const session = useSession();
  const log = useLogger(ScreenId.ConnectTools);
  const ide = ideOrDefault(session.ide);
  const projectDir = session.projectDir;
  const available = useMemo(() => getMcpServers(), []);
  const [serverStatuses, setServerStatuses] = useState<Statuses>({});
  // While set, overrides the phase otherwise derived from serverStatuses.
  const [phaseOverride, setPhaseOverride] = useState<McpPhase | null>('detecting');
  const phase = phaseOverride ?? resolvePhaseFromStatuses(serverStatuses);

  const connectedNames = useMemo(
    () => MCP_SERVER_NAMES.filter((name) => serverStatuses[name] === 'installed'),
    [serverStatuses],
  );

  useEffect(
    function syncConnectedMcps() {
      const current = $session.get().connectedMcps;
      const alreadyInSync =
        connectedNames.length === current.length &&
        connectedNames.every((n, i) => n === current[i]);
      if (alreadyInSync) return;

      store.setConnectedMcps(connectedNames);
    },
    [connectedNames],
  );

  const register = useCallback(
    async function register(names: McpServerName[]): Promise<Statuses> {
      const results: Statuses = {};
      for (const name of names) {
        const url = getMcpServer(name).url;
        try {
          await effects.mcp.register(ide, { serverName: name, projectDir }, unmounted);
          log(mcpRegistered({ name, url, ide }));
          results[name] = 'installed';
        } catch (err) {
          log(failed(`Register ${name} → ${url} [${ide}]`, err));
        }
      }
      return results;
    },
    [effects, ide, projectDir, unmounted, log],
  );

  useEffect(
    function detectAndUpdate() {
      async function run() {
        const { statuses, preference } = await effects.mcp.detect(ide, projectDir);
        if (unmounted.aborted) return;

        for (const [name, status] of Object.entries(statuses)) {
          log(mcpDetected(name, status));
        }
        setServerStatuses(statuses);

        if (allServersInstalled(statuses)) return setPhaseOverride('already-connected');

        // Entries an older CLI wrote with a fixed token are ours to replace; others the user
        // chooses, unless they already chose to connect.
        const toUpdate = MCP_SERVER_NAMES.filter(
          (name) =>
            statuses[name] === 'needs-update' ||
            (preference === 'connected' && statuses[name] === 'not-installed'),
        );
        if (toUpdate.length === 0) return setPhaseOverride(null);

        setPhaseOverride('connecting');
        const results = await register(toUpdate);
        if (unmounted.aborted) return;
        setServerStatuses((prev) => ({ ...prev, ...results }));
        setPhaseOverride(null);
      }

      run().catch((err) => {
        if (unmounted.aborted) return;
        log(failed('Detect Confidence tools', err));
        setPhaseOverride('ask-install');
      });
    },
    [effects, ide, projectDir, unmounted, log, register],
  );

  function connect(value: string) {
    setPhaseOverride('connecting');

    const names =
      value === 'all'
        ? MCP_SERVER_NAMES.filter((name) => serverStatuses[name] !== 'installed')
        : [value as McpServerName];

    register(names)
      .then((results) => {
        if (unmounted.aborted) return;
        setServerStatuses((prev) => ({ ...prev, ...results }));
        effects.mcp.savePreference('connected');
        setPhaseOverride(null);
      })
      .catch((err) => {
        if (unmounted.aborted) return;
        log(failed('Connect Confidence tools', err));
        setPhaseOverride(null);
      });
  }

  function skip() {
    effects.mcp.savePreference('skipped');
    setPhaseOverride('skipped');
  }

  const signInHint = getIntegration(ide).mcpSignInHint;
  return { phase, serverStatuses, available, connectedNames, signInHint, connect, skip };
}

function resolvePhaseFromStatuses(statuses: Statuses): McpPhase {
  return allServersInstalled(statuses) ? 'connected' : 'ask-install';
}
