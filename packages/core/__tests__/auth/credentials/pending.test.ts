import { readdirSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { prepareAuthTokens } from '@spotify-confidence/testing/auth';
import {
  clearPendingDevice,
  readPendingDevice,
  updatePendingDevice,
  writePendingDevice,
  type PendingDevice,
} from '#auth/credentials/pending.js';
import { profileDir } from '#auth/credentials/paths.js';

const signIn = (deviceCode: string): PendingDevice => ({
  deviceCode,
  interval: 5,
  expiresAt: Date.now() + 60_000,
});

describe('pending device sign-in', () => {
  it('keeps a newer sign-in when an older one finishes', () => {
    using _auth = prepareAuthTokens('none');
    writePendingDevice(signIn('newer'));

    clearPendingDevice(undefined, 'older');

    expect(readPendingDevice()?.deviceCode).toBe('newer');
  });

  it('removes its own code when it finishes', () => {
    using _auth = prepareAuthTokens('none');
    writePendingDevice(signIn('own'));

    clearPendingDevice(undefined, 'own');

    expect(readPendingDevice()).toBeUndefined();
  });

  it('does not fail when a logout already removed the code', () => {
    using _auth = prepareAuthTokens('none');

    const sut = () => clearPendingDevice(undefined, 'gone');

    expect(sut).not.toThrow();
  });

  it('does not save progress over a newer sign-in', () => {
    // Arrange
    using _auth = prepareAuthTokens('none');
    const newer = signIn('newer');
    writePendingDevice(signIn('older'));
    writePendingDevice(newer);

    // Act
    const sut = updatePendingDevice({ ...signIn('older'), nextPollAt: 1 });

    // Assert
    expect(sut).toBe(false);
    expect(readPendingDevice()).toEqual(newer);
  });

  it('saves progress while the sign-in is still the pending one', () => {
    using _auth = prepareAuthTokens('none');
    writePendingDevice(signIn('own'));

    const sut = updatePendingDevice({ ...signIn('own'), nextPollAt: 1 });

    expect(sut).toBe(true);
    expect(readPendingDevice()?.nextPollAt).toBe(1);
  });

  it('recovers from a lock left by a process that died', () => {
    // Arrange
    using _auth = prepareAuthTokens('none');
    writePendingDevice(signIn('older'));
    const lock = join(profileDir(), 'pending-device.json.lock');
    writeFileSync(lock, '');
    const anHourAgo = new Date(Date.now() - 3_600_000);
    utimesSync(lock, anHourAgo, anHourAgo);

    // Act
    writePendingDevice(signIn('newer'));

    // Assert
    expect(readPendingDevice()?.deviceCode).toBe('newer');
    expect(readdirSync(profileDir()).filter((f) => f.includes('.lock'))).toEqual([]);
  });
});
