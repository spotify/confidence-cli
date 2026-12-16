#!/usr/bin/env node

import '@spotify-confidence/core/prelude';

import yargs from 'yargs';
import { hideBin } from 'yargs/helpers';
import { setClientInfo } from '@spotify-confidence/core';
import { CLI_OPTIONS, defaultCommand, helpCommand, type Command } from '../src/commands/index.js';
import { APP_NAME, APP_VERSION } from '../src/meta.js';

setClientInfo({ name: 'confidence-quickstart', version: APP_VERSION });

const cli = yargs(hideBin(process.argv)).scriptName(APP_NAME).usage('$0 [command]');

for (const { name, option } of CLI_OPTIONS) {
  cli.option(name, option);
}

for (const command of [defaultCommand, helpCommand] satisfies Command[]) {
  cli.command(
    [command.name, ...(command.aliases ?? [])],
    command.description,
    () => {},
    command.handler,
  );
}

cli.help(false).version(false).strict().parse();
