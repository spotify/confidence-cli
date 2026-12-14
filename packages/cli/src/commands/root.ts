import yargs, { type Argv } from 'yargs';
import { CONFIDENCE_DOCS_URL, setClientInfo } from '@spotify-confidence/core';
import { APP_NAME, CLI_VERSION } from '@meta';
import { debugMiddleware, telemetryMiddleware } from '@utils/index.js';
import { explicitFlagsMiddleware } from '@input/index.js';
import { loginCommand } from './login.js';
import { signupCommand } from './signup.js';
import { bootstrapCommand } from './bootstrap.js';
import { logoutCommand } from './logout.js';
import { whoamiCommand } from './whoami.js';
import { configCommand } from './config.js';
import { docsCommand } from './docs.js';
import { eventsCommand } from './events.js';
import { flagsCommand } from './flags.js';
import { recordingsCommand } from './recordings.js';
import { sdkCommand } from './sdk.js';
import { quickstartCommand } from './quickstart.js';
import { mcpCommand } from './mcp.js';
import { updateCommand } from './update.js';
import { pluginCommand } from './plugin.js';
import { migrateCommand } from './migrate.js';
import { warehouseCommand } from './warehouse.js';
import { clientsCommand } from './clients.js';
import { dataCommand } from './data.js';

export function buildCli(args: string[]): Argv {
  setClientInfo({ name: 'confidence-cli', version: CLI_VERSION });
  const cli = yargs(args);
  return cli
    .scriptName(APP_NAME)
    .usage('$0 <command> [options]')
    .option('json', {
      type: 'boolean',
      default: false,
      describe: 'Force JSON output',
    })
    .option('output', {
      type: 'string',
      choices: ['json', 'table', 'plain'] as const,
      describe: 'Output format',
    })
    .option('profile', {
      type: 'string',
      describe: 'Use named auth profile',
    })
    .option('color', {
      type: 'boolean',
      default: true,
      describe: 'Enable colors (use --no-color to disable)',
    })
    .option('dry-run', {
      type: 'boolean',
      default: false,
      describe: 'Preview without executing',
    })
    .option('debug', {
      type: 'boolean',
      default: false,
      describe: 'Verbose/diagnostic output',
    })
    .option('telemetry', {
      type: 'boolean',
      default: true,
      describe: 'Collect anonymous usage telemetry (disable with --no-telemetry)',
    })
    .middleware(explicitFlagsMiddleware(cli))
    .middleware(debugMiddleware)
    .middleware(telemetryMiddleware)
    .command(loginCommand)
    .command(signupCommand)
    .command(bootstrapCommand)
    .command(logoutCommand)
    .command(whoamiCommand)
    .command(configCommand)
    .command(docsCommand)
    .command(eventsCommand)
    .command(flagsCommand)
    .command(recordingsCommand)
    .command(sdkCommand)
    .command(quickstartCommand)
    .command(mcpCommand)
    .command(updateCommand)
    .command(pluginCommand)
    .command(migrateCommand)
    .command(warehouseCommand)
    .command(dataCommand)
    .command(clientsCommand)
    .example(
      '$0 bootstrap --org Acme --email dev@acme.com --json',
      'Bootstrap an unclaimed workspace (agent-first, no browser)',
    )
    .example(
      '$0 login --no-wait',
      'Start headless two-step sign-in (or use --client-id/--client-secret)',
    )
    .example('$0 docs search "react sdk" --json', 'Search SDK guides (no login needed)')
    .example('$0 flags create my-flag --json', 'Create a feature flag')
    .example(
      '$0 flags eval my-flag --client-secret <secret> --json',
      'Evaluate a flag via the public resolve API',
    )
    .example('$0 quickstart', 'Launch the interactive TUI setup wizard (human terminals)')
    .epilogue(
      `Agents & scripts: use --json on any command. No MCP server is required for signup or setup.\nDocs: ${CONFIDENCE_DOCS_URL}`,
    )
    .demandCommand(1, `Run "${APP_NAME} --help" to see available commands.`)
    .strict()
    .help()
    .version(CLI_VERSION);
}
