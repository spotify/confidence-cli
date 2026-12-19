import { describe, it, expect } from 'bun:test';
import { approveDeviceLogin } from '@spotify-confidence/testing';
import { readCredentials } from '@spotify-confidence/core';
import { prepareAuthTokens } from '@spotify-confidence/testing/auth';
import { captureOutput } from '../helpers/capture.js';
import { runCli as run } from '../helpers/run-command.js';

describe('logout', () => {
  it('removes stored credentials and confirms', async () => {
    using _auth = prepareAuthTokens('valid');
    using output = captureOutput();

    await run(['logout', '--output=plain']);

    expect(readCredentials()).toBeNull();
    expect(output.stdout.trim()).toBe('Logged out.');
  });

  it('confirms even when already logged out', async () => {
    using _auth = prepareAuthTokens('none');
    using output = captureOutput();

    await run(['logout']);

    expect(output.stderr + output.stdout).toContain('Logged out.');
  });

  it('previews the selected profile without cancelling its pending sign-in', async () => {
    // Arrange
    using _auth = prepareAuthTokens('none');
    const token = approveDeviceLogin();
    using output = captureOutput();
    await run(['login', '--no-wait', '--profile=work', '--output=plain']);

    // Act
    await run(['logout', '--profile=work', '--dry-run']);
    await run(['login', '--finish', '--profile=work']);

    // Assert
    expect(output.stdout).toContain('"profile": "work"');
    expect(readCredentials('work')?.accessToken).toBe(token);
  });

  it('clears only the named profile and confirms with one JSON result', async () => {
    // Arrange
    using _auth = prepareAuthTokens('valid');
    const previous = readCredentials();
    const token = approveDeviceLogin();
    {
      using _output = captureOutput();
      await run(['login', '--profile=work']);
    }
    expect(readCredentials('work')?.accessToken).toBe(token);

    // Act
    using output = captureOutput();
    await run(['logout', '--profile=work', '--json']);

    // Assert
    expect(readCredentials('work')).toBeNull();
    expect(readCredentials()).toEqual(previous);
    expect(JSON.parse(output.stdout)).toEqual({ data: { message: 'Logged out.' } });
  });
});
