import { readNpmDeps } from '../../providers/deps/index.js';
import type { FrameworkConfig } from '../types.js';

export const reactFramework: FrameworkConfig = {
  id: 'react',
  name: 'React',
  docsUrl: 'https://confidence.spotify.com/docs/sdk/react',
  sdkPackage: '@spotify-confidence/sdk',
  detect: async (dir) => {
    const deps = readNpmDeps(dir);
    return deps.has('react') && !deps.has('next');
  },
};
