import { latest, resolveSdkProfile as sut } from '@spotify-confidence/core';
import { manifestAtTag, resolverTags } from '@spotify-confidence/testing';

const JAVA = 'SDK_ID_JAVA_LOCAL_PROVIDER';
const PREFIX = 'openfeature-provider-java-v';

function manifest(profile: string) {
  return {
    version: 1,
    profiles: { [profile]: { description: 'host' } },
    sdks: { [JAVA]: { alias: 'java', profile, tagPrefix: PREFIX } },
  };
}

describe('resolveSdkProfile', () => {
  it('reads the profile from the manifest at the given release', async () => {
    resolverTags(PREFIX, ['1.0.0', '1.1.0']);
    manifestAtTag(`${PREFIX}1.0.0`, manifest('OPENFEATURE_ST_9'));

    await expect(sut(JAVA, '1.0.0')).resolves.toEqual({
      status: 'resolved',
      profile: 'OPENFEATURE_ST_9',
      version: '1.0.0',
      source: 'tag',
    });
  });

  it('uses the latest release, release candidates included, when no version is given', async () => {
    resolverTags(PREFIX, ['1.0.0', '1.1.0-rc2', '1.1.0-rc10']);
    manifestAtTag(`${PREFIX}1.1.0-rc10`, manifest('OPENFEATURE_MT_2'));

    await expect(sut(JAVA)).resolves.toMatchObject({
      profile: 'OPENFEATURE_MT_2',
      version: '1.1.0-rc10',
    });
  });

  it('falls back to the bundled mapping for a release that predates the manifest', async () => {
    resolverTags(PREFIX, ['0.9.0']);

    await expect(sut(JAVA, '0.9.0')).resolves.toEqual({
      status: 'resolved',
      profile: 'OPENFEATURE_MT_1',
      version: '0.9.0',
      source: 'bundled',
    });
  });

  it('reports a release whose manifest does not list the SDK as unsupported', async () => {
    resolverTags(PREFIX, ['2.0.0']);
    manifestAtTag(`${PREFIX}2.0.0`, { ...manifest('OPENFEATURE_MT_1'), sdks: {} });

    await expect(sut(JAVA, '2.0.0')).resolves.toEqual({ status: 'unsupported', version: '2.0.0' });
  });

  it('reports an SDK the CLI does not know', async () => {
    await expect(sut('SDK_ID_COBOL_PROVIDER')).resolves.toEqual({ status: 'unknown' });
  });
});

describe('latest', () => {
  it('ranks a release above its release candidates', () => {
    expect(latest(['1.1.0-rc3', '1.1.0', '1.0.9'])).toBe('1.1.0');
  });
});
