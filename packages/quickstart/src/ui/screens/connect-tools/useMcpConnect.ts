import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  type McpServer,
  type McpServerName,
  type McpServerStatus,
  MCP_SERVER_NAMES,
  allServersConnected,
  getMcpServer,
  getMcpServers,
  isValidToken,
} from '@spotify-confidence/core';
import { useLogger } from '../../hooks/useLog.js';
import { useUnmountSignal } from '../../hooks/useUnmountSignal.js';
import { useWizardEffects } from '../../hooks/useWizardEffects.js';
import { ideOrDefault } from '../../lib/ide-config.js';
import { failed } from '../../lib/log-messages.js';
import { ScreenId } from '../../lib/session.js';
import { useSession, $session, store } from '../../store.js';
import { mcpDetected, mcpRegistered, mcpVerified } from './log-messages.js';

export type McpPhase =
  | 'detecting'
  | 'already-connected'
  | 'ask-install'
  | 'auth-expired'
  | 'connecting'
  | 'connected'
  | 'skipped';

export type McpConnectState = {
  phase: McpPhase;
  serverStatuses: Record<string, McpServerStatus>;
  available: McpServer[];
  connectedNames: string[];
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
    () => MCP_SERVER_NAMES.filter((name) => serverStatuses[name] === 'connected'),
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

  const registerAndVerify = useCallback(
    async function registerAndVerify(
      names: McpServerName[],
      token: string | undefined,
    ): Promise<Statuses> {
      for (const name of names) {
        const url = getMcpServer(name).url;
        try {
          await effects.mcp.register(ide, { serverName: name, projectDir, accessToken: token });
          log(mcpRegistered({ name, url, ide }));
        } catch (err) {
          // Verification below reports the resulting status.
          log(failed(`Register ${name} → ${url} [${ide}]`, err));
        }
      }

      const results = await Promise.all(
        names.map(async (name) => {
          const status = await effects.mcp.verify(name, token, unmounted);
          log(mcpVerified(getMcpServer(name).url, status));
          return [name, status] as const;
        }),
      );

      return Object.fromEntries(results);
    },
    [effects, ide, projectDir, unmounted, log],
  );

  useEffect(
    function detectAndAutoConnect() {
      async function run() {
        const { statuses, preference } = await effects.mcp.detect(ide, projectDir);
        if (unmounted.aborted) return;

        for (const [name, status] of Object.entries(statuses)) {
          log(mcpDetected(getMcpServer(name as McpServerName).url, status));
        }
        setServerStatuses(statuses);

        if (preference !== 'connected') return setPhaseOverride(null);
        if (allServersConnected(statuses)) return setPhaseOverride('already-connected');

        const token = $session.get().authState.token;
        const needReconnect = MCP_SERVER_NAMES.filter((name) => needsReconnect(statuses[name]));
        if (!token || !isValidToken(token) || needReconnect.length === 0) {
          return setPhaseOverride(null);
        }

        setPhaseOverride('connecting');
        const results = await registerAndVerify(needReconnect, token);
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
    [effects, ide, projectDir, unmounted, log, registerAndVerify],
  );

  function connect(value: string) {
    setPhaseOverride('connecting');

    const names =
      value === 'all'
        ? MCP_SERVER_NAMES.filter((name) => serverStatuses[name] !== 'connected')
        : [value as McpServerName];

    registerAndVerify(names, $session.get().authState.token)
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

  return { phase, serverStatuses, available, connectedNames, connect, skip };
}

function resolvePhaseFromStatuses(statuses: Statuses): McpPhase {
  const values = Object.values(statuses);
  if (values.length > 0 && values.every((s) => s === 'connected')) return 'connected';
  if (values.some((s) => s === 'auth-expired')) return 'auth-expired';
  return 'ask-install';
}

function needsReconnect(status: McpServerStatus | undefined): boolean {
  return status === 'installed' || status === 'auth-expired';
}
