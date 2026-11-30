import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { noop } from '@spotify-confidence/shared-kernel';
import type { ProjectType } from './types.js';

function writePackageJson(
  dir: string,
  deps: Record<string, string>,
  field: 'dependencies' | 'devDependencies' = 'dependencies',
): void {
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ [field]: deps }));
}

function writeFile(dir: string, filename: string, content: string): void {
  writeFileSync(join(dir, filename), content);
}

export const SCAFFOLDS: Record<ProjectType, (dir: string) => void> = {
  empty: noop,

  react: (dir) => writePackageJson(dir, { react: '^19.0.0' }),
  nextjs: (dir) => writePackageJson(dir, { react: '^19.0.0', next: '^15.0.0' }),

  'react-eppo': (dir) =>
    writePackageJson(dir, { react: '^19.0.0', '@eppo/js-client-sdk': '^1.0.0' }),
  'react-statsig': (dir) =>
    writePackageJson(dir, { react: '^19.0.0', '@statsig/js-client': '^1.0.0' }),
  'react-posthog-statsig': (dir) =>
    writePackageJson(dir, {
      react: '^19.0.0',
      'posthog-js': '^1.0.0',
      '@statsig/react-sdk': '^2.0.0',
    }),

  optimizely: (dir) => writePackageJson(dir, { '@optimizely/optimizely-sdk': '^5.0.0' }),
  posthog: (dir) => writePackageJson(dir, { 'posthog-js': '^1.0.0' }),
  statsig: (dir) => writePackageJson(dir, { '@statsig/js-client': '^1.0.0' }),
  'statsig-node': (dir) => writePackageJson(dir, { 'statsig-node': '^1.0.0' }, 'devDependencies'),

  'python-posthog': (dir) => writeFile(dir, 'requirements.txt', 'posthog>=3.0.0\nflask==2.0.0\n'),
  'python-statsig': (dir) =>
    writeFile(
      dir,
      'pyproject.toml',
      `[project]\nname = "myapp"\ndependencies = [\n  "statsig>=1.0.0",\n  "flask"\n]\n`,
    ),
};
