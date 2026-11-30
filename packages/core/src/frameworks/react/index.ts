import { readNpmDeps } from '../../providers/deps/index.js';
import { docsUrl } from '../../constants.js';
import type { FrameworkConfig } from '../types.js';

export const reactFramework: FrameworkConfig = {
  id: 'react',
  name: 'React',
  docsUrl: docsUrl('sdks/client/javascript'),
  sdkPackage: '@spotify-confidence/sdk',
  detect: async (dir) => {
    const deps = readNpmDeps(dir);
    return deps.has('react') && !deps.has('next');
  },
};
