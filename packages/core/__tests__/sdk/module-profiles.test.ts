import { describe, it, expect } from 'bun:test';
import { createProfileResolver, latest } from '@spotify-confidence/core';
import {
  manifestAtTag,
  resolverTagRequests,
  resolverTags,
  resolverTagsFail,
} from '@spotify-confidence/testing';

const JAVA = 'SDK_ID_JAVA_LOCAL_PROVIDER';
const PREFIX = 'openfeature-provider-java-v';

function manifest(profile: string) {
  return {
    version: 1,
    profiles: { [profile]: { description: 'host' } },
    sdks: { [JAVA]: { alias: 'java', profile, tagPrefix: PREFIX } },
  };
}

describe('createProfileResolver', () => {
  it('reads the profile from the manifest at the given release', async () => {
    const sut = createProfileResolver();
    resolverTags(PREFIX, ['1.0.0', '1.1.0']);
    manifestAtTag(`${PREFIX}1.0.0`, manifest('OPENFEATURE_ST_9'));

    await expect(sut(JAVA, '1.0.0')).resolves.toEqual({
      status: 'resolved',
      profile: 'OPENFEATURE_ST_9',
      version: '1.0.0',
    });
  });

  it('uses the latest release, release candidates included, when no version is given', async () => {
    const sut = createProfileResolver();
    resolverTags(PREFIX, ['1.0.0', '1.1.0-rc2', '1.1.0-rc10']);
    manifestAtTag(`${PREFIX}1.1.0-rc10`, manifest('OPENFEATURE_MT_2'));

    await expect(sut(JAVA)).resolves.toMatchObject({
      profile: 'OPENFEATURE_MT_2',
      version: '1.1.0-rc10',
    });
  });

  it.each([
    ['its release has no manifest', ['0.9.0'], 'no_manifest'],
    ['no release has that version', ['1.0.0'], 'unknown_version'],
  ])('marks the bundled guess as unverified when %s', async (_, tags, reason) => {
    const sut = createProfileResolver();
    resolverTags(PREFIX, tags);

    await expect(sut(JAVA, '0.9.0')).resolves.toMatchObject({
      status: 'unverified',
      profile: 'OPENFEATURE_MT_1',
      reason,
    });
  });

  it('marks the bundled guess as unverified when GitHub cannot be reached', async () => {
    const sut = createProfileResolver();
    resolverTagsFail();

    await expect(sut(JAVA, '1.0.0')).resolves.toMatchObject({
      status: 'unverified',
      reason: 'github_unavailable',
    });
  });

  it('lists an SDK’s tags once per resolver', async () => {
    const sut = createProfileResolver();
    resolverTags(PREFIX, ['1.0.0', '2.0.0']);

    await Promise.all([sut(JAVA, '1.0.0'), sut(JAVA, '2.0.0'), sut(JAVA)]);

    expect(resolverTagRequests()).toHaveLength(1);
  });

  it('reports a release whose manifest does not list the SDK as unsupported', async () => {
    const sut = createProfileResolver();
    resolverTags(PREFIX, ['2.0.0']);
    manifestAtTag(`${PREFIX}2.0.0`, { ...manifest('OPENFEATURE_MT_1'), sdks: {} });

    await expect(sut(JAVA, '2.0.0')).resolves.toEqual({ status: 'unsupported', version: '2.0.0' });
  });

  it('reports an SDK the CLI does not know', async () => {
    const sut = createProfileResolver();

    await expect(sut('SDK_ID_COBOL_PROVIDER')).resolves.toEqual({ status: 'unknown' });
  });
});

describe('latest', () => {
  it('ranks a release above its release candidates', () => {
    expect(latest(['1.1.0-rc3', '1.1.0', '1.0.9'])).toBe('1.1.0');
  });
});
