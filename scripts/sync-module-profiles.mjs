// Refreshes the bundled module-profiles.json from released manifests only: each SDK's entry
// comes from the manifest at that SDK's latest release tag (release candidates included),
// matching what the CLI reads at runtime. SDKs whose latest release has no manifest keep
// their current entry. Set GITHUB_TOKEN to avoid the unauthenticated rate limit.
import { readFile, writeFile } from 'node:fs/promises';

const FILE = new URL('../packages/core/src/sdk/module-profiles.json', import.meta.url);
const REPO = 'spotify/confidence-resolver';
const VERSION = /^(\d+)\.(\d+)\.(\d+)(?:-rc(\d+))?$/;
const headers = process.env.GITHUB_TOKEN
  ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` }
  : {};

const rank = (v) => {
  const [, major, minor, patch, rc] = VERSION.exec(v);
  return [major, minor, patch, rc ?? Infinity].map(Number);
};
const compare = (a, b) => {
  const [ra, rb] = [rank(a), rank(b)];
  return ra.map((n, i) => n - rb[i]).find((d) => d !== 0) ?? 0;
};

async function latestVersion(prefix) {
  const res = await fetch(`https://api.github.com/repos/${REPO}/git/matching-refs/tags/${prefix}`, {
    headers,
  });
  if (!res.ok) throw new Error(`Listing ${prefix} tags failed: HTTP ${res.status}`);
  const versions = (await res.json())
    .map((r) => r.ref.slice(`refs/tags/${prefix}`.length))
    .filter((v) => VERSION.test(v));
  return versions.sort(compare).at(-1);
}

async function manifestAt(tag) {
  const res = await fetch(
    `https://raw.githubusercontent.com/${REPO}/refs/tags/${tag}/module-profiles.json`,
  );
  return res.ok ? res.json() : undefined;
}

const bundled = JSON.parse(await readFile(FILE, 'utf8'));
for (const [sdkId, entry] of Object.entries(bundled.sdks)) {
  const version = await latestVersion(entry.tagPrefix);
  const manifest = version && (await manifestAt(`${entry.tagPrefix}${version}`));
  const released = manifest?.version === bundled.version && manifest.sdks[sdkId];
  if (!released) {
    console.log(`${sdkId}: kept (${version ?? 'no release'} has no manifest entry)`);
    continue;
  }
  bundled.sdks[sdkId] = { ...entry, ...released };
  bundled.profiles[released.profile] = manifest.profiles[released.profile];
  console.log(`${sdkId}: ${released.profile} from ${entry.tagPrefix}${version}`);
}
await writeFile(FILE, `${JSON.stringify(bundled, null, 2)}\n`);
