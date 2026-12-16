import { defineConfig } from 'tsdown';

export default defineConfig({
  entry: ['bin/cli.ts', 'src/index.ts', 'src/launch.ts'],
  outDir: 'dist',
  format: 'esm',
  platform: 'node',
  target: 'node24',
  clean: true,
  dts: false,
  fixedExtension: false,
  // Onboarding steps are imported as text and embedded in the bundle.
  loader: { '.md': 'text' },
  deps: {
    alwaysBundle: ['@spotify-confidence/core', '@spotify-confidence/shared-kernel'],
    neverBundle: ['react', 'ink', '@inkjs/ui'],
  },
});
