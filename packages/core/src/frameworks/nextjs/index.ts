import { readNpmDeps } from '../../providers/deps/index.js';
import { docsUrl } from '../../constants.js';
import type { FrameworkConfig } from '../types.js';

export const nextjsFramework: FrameworkConfig = {
  id: 'nextjs',
  name: 'Next.js',
  docsUrl: docsUrl('sdks/server/nextjs'),
  sdkPackage: '@spotify-confidence/sdk',
  detect: async (dir) => {
    const deps = readNpmDeps(dir);
    return deps.has('next');
  },
};
