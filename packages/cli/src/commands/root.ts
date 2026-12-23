import yargs, { type Argv } from 'yargs';
import { CONFIDENCE_DOCS_URL, setClientInfo } from '@spotify-confidence/core';
import { APP_NAME, CLI_VERSION } from '@meta';
import { debugMiddleware, telemetryMiddleware } from '@utils/index.js';
import { explicitFlagsMiddleware } from '@input/index.js';
import { loginCommand } from './login.js';
import { signupCommand } from './signup.js';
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
import { telemetryCommand } from './telemetry.js';

export function buildCli(args: string[]): Argv {
  setClientInfo({ name: 'confidence-cli', version: CLI_VERSION });
  const cli = yargs(args);
  return (
    cli
      .scriptName(APP_NAME)
      // Return instead of exiting, so the command's result can still be sent.
      .exitProcess(false)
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
        describe:
          'Collect anonymous usage telemetry (disable with --no-telemetry or DO_NOT_TRACK=1)',
      })
      .middleware(explicitFlagsMiddleware(cli))
      .middleware(debugMiddleware)
      .middleware(telemetryMiddleware)
      .command(loginCommand)
      .command(signupCommand)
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
      .command(telemetryCommand)
      .example('$0 login', 'Sign in to Confidence')
      .example('$0 signup', 'Create a new Confidence account')
      .example('$0 login --no-wait --json', 'Get an approval link for an agent or remote shell')
      .example('$0 login --finish --json', 'Finish sign-in in the same environment after approval')
      .example('$0 flags setup', 'Set up feature flags in your project')
      .example('$0 docs search "feature flags"', 'Search the documentation')
      .example('$0 events list', 'List all event definitions')
      .example('$0 quickstart', 'Launch the interactive setup wizard')
      .example('$0 update', 'Update to the latest CLI version')
      .epilogue(`Docs: ${CONFIDENCE_DOCS_URL}`)
      .demandCommand(1, `Run "${APP_NAME} --help" to see available commands.`)
      .strict()
      .help()
      .version(CLI_VERSION)
  );
}
