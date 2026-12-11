import type { ChildProcess } from 'node:child_process';
import type { IdeId, PluginScope } from '@spotify-confidence/shared-kernel';
import type { McpServerName, McpStatusMap } from './mcp/servers.js';
import type { SkillName } from './skills/const.js';

export type McpConnectOpts = {
  serverName: McpServerName;
  projectDir: string;
};

export type McpDisconnectOpts = {
  serverName: McpServerName;
  projectDir: string;
};

export type OnboardingCallbacks = {
  onStatus: (text: string) => void;
  onStdout: (line: string) => void;
  onStderr: (text: string) => void;
  onComplete: (lines: string[]) => void;
  /** `error` is a `ProcessExitError` when the agent exits with a non-zero code. */
  onError: (message: string, error: Error) => void;
};

export type OnboardingOpts = {
  prompt: string;
  projectDir: string;
};

export type ChatOpts = {
  userPrompt?: string;
  systemPrompt?: string;
  cwd: string;
};

export type IdeIntegration = {
  id: IdeId;
  name: string;
  /** The IDE's command-line tool, used to launch onboarding and chat. */
  cliCommand: string;
  /** Whether `cliCommand` is on PATH, so the agent can be launched. Derived by the registry. */
  isCliInstalled: () => boolean;
  /** How pickers name it; a superseded IDE points at its successor. Derived by the registry. */
  label: string;
  /** How to install `cliCommand`, shown when it is missing. */
  cliInstallHint: string;
  /**
   * How to sign in to the Confidence MCP servers. They are installed without a token: the IDE
   * runs their OAuth sign-in itself, keeps the token and refreshes it.
   */
  mcpSignInHint: string;
  /**
   * The IDE this one was renamed to. A superseded IDE is only offered to people still
   * using it, so new users are steered to its successor.
   */
  supersededBy?: IdeId;
  /** Onboarding runs the agent outside a project sandbox, with access to the whole file system. */
  onboardingNeedsFullFsAccess: boolean;
  mcpToolName: (server: string, tool: string) => string;
  skillInvocation: (skill: SkillName) => string;
  /**
   * Whether the IDE CLI can install and update the Confidence plugin. When false,
   * `installPlugin` only prepares the IDE (e.g. registers the marketplace), update and
   * uninstall are never called, and skills are delivered as local files only.
   */
  supportsPluginCli: boolean;

  prepare: () => Promise<void>;

  detectPlugin: (projectDir: string) => Promise<boolean>;
  installPlugin: (projectDir: string, scope?: PluginScope) => Promise<void>;
  updatePlugin: (projectDir: string, scope?: PluginScope) => Promise<void>;
  uninstallPlugin: (projectDir: string, scope?: PluginScope) => Promise<void>;

  detectMcpStatuses: (projectDir: string) => Promise<McpStatusMap>;
  connectMcpServer: (opts: McpConnectOpts) => Promise<void>;
  disconnectMcpServer: (opts: McpDisconnectOpts) => Promise<void>;

  runOnboarding: (opts: OnboardingOpts, callbacks: OnboardingCallbacks) => ChildProcess | null;
  launchChat: (opts: ChatOpts) => void;
};

/** What an IDE subdir defines; the registry derives the rest. */
export type IdeDefinition = Omit<IdeIntegration, 'isCliInstalled' | 'label'>;
