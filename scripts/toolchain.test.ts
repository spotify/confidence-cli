import { describe, expect, it } from 'bun:test';
import { basename, join } from 'node:path';

// Keeps the repo on Bun's own formatter, linter, type checker and test runner.

const root = join(import.meta.dir, '..');
const tracked = Bun.spawnSync(['git', 'ls-files'], { cwd: root }).stdout.toString().split('\n');
const read = (path: string) => Bun.file(join(root, path)).text();

const RETIRED_PACKAGE =
  /^(eslint|prettier|vitest|typescript|tsx|tsdown|lint-staged|oxlint|oxfmt|typescript-eslint)$|(^|\/)(eslint|prettier)-(config|plugin)|^@(eslint|typescript-eslint|vitest)\/|^@types\/node$/;
const RETIRED_FILE =
  /^(\.eslint.*|eslint\.config\..*|\.prettier.*|prettier\.config\..*|\.?oxlint.*|\.oxfmtrc.*|\.lintstagedrc.*|vitest\.config.*|tsdown\.config.*|pnpm-.*\.yaml|package-lock\.json|yarn\.lock)$/;
const RETIRED_COMMAND =
  /(^|[\s;&|(])(pnpm|npx|yarn|eslint|prettier|vitest|tsc|tsx|tsdown|lint-staged|oxlint|oxfmt)(?=\s|$)/;

type Manifest = {
  packageManager?: string;
  scripts?: Record<string, string>;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
};
type Step = { uses?: string; run?: string; with?: Record<string, string> };
type Workflow = { jobs: Record<string, { steps?: Step[] }> };

const manifestPaths = tracked.filter((path) => basename(path) === 'package.json');
const manifests = await Promise.all(
  manifestPaths.map(async (path) => ({ path, json: JSON.parse(await read(path)) as Manifest })),
);

const steps = (
  await Promise.all(
    tracked
      .filter((path) => /^\.github\/workflows\/.*\.ya?ml$/.test(path))
      .map(async (path) => {
        const { jobs } = Bun.YAML.parse(await read(path)) as Workflow;
        return Object.values(jobs).flatMap((job) =>
          (job.steps ?? []).map((step) => ({ path, step })),
        );
      }),
  )
).flat();

const commands = [
  ...manifests.flatMap(({ path, json }) =>
    Object.values(json.scripts ?? {}).map((command) => `${path}: ${command}`),
  ),
  ...steps.flatMap(({ path, step }) => (step.run ? [`${path}: ${step.run}`] : [])),
  ...(await Promise.all(
    tracked
      .filter((path) => path.startsWith('.husky/'))
      .map(async (path) => `${path}: ${await read(path)}`),
  )),
]
  .flatMap((command) => command.split(/&&|\n/))
  .map((command) => command.trim());

describe('toolchain', () => {
  it('has no retired packages or config files', () => {
    const packages = manifests.flatMap(({ path, json }) =>
      Object.keys({ ...json.dependencies, ...json.devDependencies })
        .filter((name) => RETIRED_PACKAGE.test(name))
        .map((name) => `${path}: ${name}`),
    );
    expect(packages).toEqual([]);
    expect(tracked.filter((path) => RETIRED_FILE.test(basename(path)))).toEqual([]);
  });

  it('runs no retired commands in scripts, hooks or CI', () => {
    expect(commands.filter((command) => RETIRED_COMMAND.test(command))).toEqual([]);
  });

  it('caps lint threads and never runs a package script by mistake', () => {
    const lint = commands.filter((command) => /\bbun lint\b/.test(command));
    const fmt = commands.filter((command) => /\bbun fmt\b/.test(command));

    expect(lint).not.toEqual([]);
    expect(lint.filter((c) => !/--threads=\d+/.test(c) || !c.includes('--no-script'))).toEqual([]);
    expect(fmt.filter((command) => !command.includes('--no-script'))).toEqual([]);
  });

  it('pins one Bun version for every CI job', () => {
    const setups = steps.filter(({ step }) => step.uses?.startsWith('oven-sh/setup-bun'));
    const unpinned = setups.filter(
      ({ step }) =>
        !/@[0-9a-f]{40}$/.test(step.uses!) || step.with?.['bun-version-file'] !== 'package.json',
    );

    expect(setups).not.toEqual([]);
    expect(unpinned).toEqual([]);
    expect(manifests.find(({ path }) => path === 'package.json')?.json.packageManager).toMatch(
      /^bun@\d+\.\d+\.\d+$/,
    );
  });

  it('type checks every project from the root', async () => {
    const { references } = JSON.parse(await read('tsconfig.json')) as {
      references: { path: string }[];
    };
    const projects = tracked
      .filter((path) => path.endsWith('/tsconfig.json'))
      .map((path) => path.replace('/tsconfig.json', ''));

    expect(references.map(({ path }) => path).sort()).toEqual(projects.sort());
  });

  // Without its own [test], `bun test` in a package's folder would use your real config and login.
  it('sets up and type checks the tests of every package', async () => {
    const tested = new Set(
      tracked.flatMap((path) => /^(packages\/[^/]+)\/__tests__\//.exec(path)?.[1] ?? []),
    );
    const root = Bun.TOML.parse(await read('bunfig.toml')) as { test: { globals: string } };

    expect(tested.size).toBeGreaterThan(0);
    for (const dir of tested) {
      const { test } = Bun.TOML.parse(await read(`${dir}/bunfig.toml`)) as { test: object };
      const { include } = JSON.parse(await read(`${dir}/tsconfig.json`)) as { include: string[] };
      expect(test).toEqual({ ...root.test, preload: ['@spotify-confidence/testing/msw'] });
      expect(include).toContain('__tests__');
    }
  });

  // The nearest bunfig.toml with [lint] or [fmt] wins, so one in a package would replace the root's.
  it('configures lint and fmt only at the root', async () => {
    const configs = tracked.filter((path) => /^bunfig.*\.toml$/.test(basename(path)));
    const own = await Promise.all(
      configs.map(async (path) => {
        const config = Bun.TOML.parse(await read(path)) as Record<string, unknown>;
        return 'lint' in config || 'fmt' in config ? [path] : [];
      }),
    );
    expect(own.flat()).toEqual(['bunfig.toml']);
  });
});
