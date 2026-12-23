import { CONFIDENCE_DOCS_URL } from '@spotify-confidence/core';
import type { Command } from './types.js';
import { CLI_OPTIONS } from './options.js';
import { defaultCommand } from './default.js';
import { APP_NAME, APP_VERSION, BIN_NAME } from '../meta.js';

const OPTION_WIDTH = 17;
const COMMAND_WIDTH = 13;

function row(left: string, right: string, width: number): string {
  return `  ${left.padEnd(width)}${right}`;
}

function optionLines(): string[] {
  return CLI_OPTIONS.flatMap(({ usage, help, option }) => {
    const lines = [row(usage, help ?? option.describe ?? '', OPTION_WIDTH)];
    if (option.choices) {
      lines.push(row('', `Choices: ${option.choices.join(', ')}`, OPTION_WIDTH));
    }
    return lines;
  });
}

function commandLines(commands: Command[]): string[] {
  return commands.flatMap(({ name, description, aliases = [] }) => [
    row(name === '$0' ? '(default)' : name, description, COMMAND_WIDTH),
    ...aliases.map((alias) =>
      row(alias, `Alias for ${name === '$0' ? 'the default command' : name}`, COMMAND_WIDTH),
    ),
  ]);
}

export const helpCommand: Command = {
  name: 'help',
  description: 'Show help information',
  handler: () => {
    const lines = [
      `${APP_NAME} v${APP_VERSION}`,
      '',
      `Usage: ${BIN_NAME} [command] [options]`,
      '',
      'Commands:',
      ...commandLines([defaultCommand, helpCommand]),
      '',
      'Options:',
      ...optionLines(),
      '',
      'Telemetry:',
      '  Anonymous usage data is collected to improve the experience.',
      '  To opt out: --no-telemetry, DO_NOT_TRACK=1 or CONFIDENCE_TELEMETRY=false',
      '',
      `Learn more: ${CONFIDENCE_DOCS_URL}`,
    ];

    console.log(lines.join('\n'));
  },
};
