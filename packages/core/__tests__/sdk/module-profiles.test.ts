import { BUNDLED_MODULE_PROFILES, loadModuleProfiles as sut } from '@spotify-confidence/core';
import { moduleProfilesReturns } from '@spotify-confidence/testing';

const REMOTE = {
  version: 1,
  profiles: { OPENFEATURE_ST_2: { description: 'Newer single-threaded host' } },
  sdks: { SDK_ID_RUST_LOCAL_PROVIDER: { alias: 'rust', profile: 'OPENFEATURE_ST_2' } },
};

describe('loadModuleProfiles', () => {
  it('uses the manifest published in the resolver repo', async () => {
    moduleProfilesReturns(REMOTE);

    await expect(sut()).resolves.toEqual({ manifest: REMOTE, source: 'remote' });
  });

  it('falls back to the bundled manifest while none is published', async () => {
    await expect(sut()).resolves.toEqual({ manifest: BUNDLED_MODULE_PROFILES, source: 'bundled' });
  });

  it('falls back to the bundled manifest when the published one has an unknown version', async () => {
    moduleProfilesReturns({ ...REMOTE, version: 2 });

    await expect(sut()).resolves.toMatchObject({ source: 'bundled' });
  });

  it('falls back to the bundled manifest when an SDK points at an unlisted profile', async () => {
    moduleProfilesReturns({ ...REMOTE, profiles: {} });

    await expect(sut()).resolves.toMatchObject({ source: 'bundled' });
  });
});
