// Lays out the npm packages for a release in dist/npm/, from the binaries `compile.ts --all` wrote:
//
//   dist/npm/cli-<platform>/  @spotify-confidence/cli-<platform>: one native binary, limited by os/cpu/libc
//   dist/npm/cli/             @spotify-confidence/cli: stub bin, postinstall and fallback wrapper
//   dist/npm/quickstart/      @spotify-confidence/quickstart: `confidence-quickstart` → `confidence quickstart`
//
// Publish the platform packages first, then cli, then quickstart (see .github/workflows/release.yml).
// `--quickstart` writes only dist/npm/quickstart/, which needs no binaries.
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

import { TARGETS, binaryName, type PlatformKey } from './targets.ts';

type Manifest = {
  name: string;
  version: string;
  description: string;
  license: string;
  repository: { type: string; url: string; directory: string };
};

const CLI_DIR = fileURLToPath(new URL('..', import.meta.url));
const QUICKSTART_DIR = join(CLI_DIR, '../quickstart');
const NATIVE = join(CLI_DIR, 'dist/native');
const OUT = join(CLI_DIR, 'dist/npm');

const readManifest = (dir: string) =>
  JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as Manifest;
const cli = readManifest(CLI_DIR);
const quickstart = readManifest(QUICKSTART_DIR);
const common = {
  license: cli.license,
  repository: cli.repository,
  publishConfig: { access: 'public' },
};

function write(dir: string, manifest: object, files: Record<string, string> = {}): void {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'package.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  for (const [to, from] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, to)), { recursive: true });
    copyFileSync(from, join(dir, to));
  }
}

function platformManifest(key: PlatformKey) {
  const [os, cpu, libc] = key.split('-');
  return {
    name: `${cli.name}-${key}`,
    version: cli.version,
    description: `The ${key} binary for ${cli.name}. Install ${cli.name} instead.`,
    ...common,
    os: [os],
    cpu: [cpu],
    // npm skips a glibc package on musl and the reverse; older npm installs both, which still works.
    ...(os === 'linux' ? { libc: [libc === 'musl' ? 'musl' : 'glibc'] } : {}),
    files: [binaryName(key)],
  };
}

const { values } = parseArgs({ options: { quickstart: { type: 'boolean', default: false } } });

function packCli(): void {
  for (const key of Object.keys(TARGETS) as PlatformKey[]) {
    const binary = join(NATIVE, key, binaryName(key));
    if (!existsSync(binary))
      throw new Error(`Missing ${binary}: run \`bun scripts/compile.ts --all\` first.`);
    const dir = join(OUT, `cli-${key}`);
    write(dir, platformManifest(key), { [binaryName(key)]: binary });
    chmodSync(join(dir, binaryName(key)), 0o755);
  }

  write(
    join(OUT, 'cli'),
    {
      name: cli.name,
      version: cli.version,
      description: cli.description,
      ...common,
      bin: { confidence: 'bin/confidence.exe' },
      scripts: { postinstall: 'node install.cjs' },
      optionalDependencies: Object.fromEntries(
        Object.keys(TARGETS).map((key) => [`${cli.name}-${key}`, cli.version]),
      ),
      files: ['bin/confidence.exe', 'install.cjs', 'cli-wrapper.cjs', 'platform.cjs'],
    },
    {
      'bin/confidence.exe': join(CLI_DIR, 'npm/stub.sh'),
      'install.cjs': join(CLI_DIR, 'npm/install.cjs'),
      'cli-wrapper.cjs': join(CLI_DIR, 'npm/cli-wrapper.cjs'),
      'platform.cjs': join(CLI_DIR, 'npm/platform.cjs'),
      'README.md': join(CLI_DIR, 'README.md'),
    },
  );
  chmodSync(join(OUT, 'cli/bin/confidence.exe'), 0o755);
}

function packQuickstart(): void {
  write(
    join(OUT, 'quickstart'),
    {
      name: quickstart.name,
      version: quickstart.version,
      description: quickstart.description,
      ...common,
      repository: quickstart.repository,
      bin: { 'confidence-quickstart': 'bin/confidence-quickstart.cjs' },
      dependencies: { [cli.name]: `^${cli.version}` },
      files: ['bin/confidence-quickstart.cjs'],
    },
    {
      'bin/confidence-quickstart.cjs': join(CLI_DIR, 'npm/quickstart-bin.cjs'),
      ...(existsSync(join(QUICKSTART_DIR, 'README.md'))
        ? { 'README.md': join(QUICKSTART_DIR, 'README.md') }
        : {}),
    },
  );
}

rmSync(OUT, { recursive: true, force: true });
if (!values.quickstart) packCli();
packQuickstart();
console.log(
  `Packed ${values.quickstart ? '' : `${cli.name} ${cli.version} with its platform packages, and `}${quickstart.name} ${quickstart.version} into ${OUT}`,
);
