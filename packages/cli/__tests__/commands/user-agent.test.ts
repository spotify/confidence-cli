import { describe, it, expect } from 'bun:test';
import { restRequests, restReturns } from '@spotify-confidence/testing';
import { prepareAuthTokens } from '@spotify-confidence/testing/auth';
import { CLI_VERSION } from '@meta';
import { captureOutput } from '../helpers/capture.js';
import { runCli as sut } from '../helpers/run-command.js';

describe('User-Agent', () => {
  it('names the CLI and its version on API requests', async () => {
    using _auth = prepareAuthTokens('valid');
    using _output = captureOutput();
    restReturns('iam', 'GET /v1/clients', { body: { clients: [] } });

    await sut(['clients', 'list']);

    expect(restRequests('iam')[0]?.userAgent).toMatch(
      new RegExp(`^confidence-cli/${CLI_VERSION.replaceAll('.', '\\.')} `, 'u'),
    );
  });
});
