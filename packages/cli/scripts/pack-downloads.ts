// Archives the binaries for the GitHub release, which install.sh downloads, in dist/release/:
//
//   confidence-<platform>.tar.gz (.zip for Windows) and SHA256SUMS
//
// `--platform` archives only this machine's binary, into dist/release-smoke/.
import { mkdirSync, rmSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { parseArgs } from 'node:util';

import { $ } from 'bun';

import { compiledBinaries } from './targets.js';

const { values } = parseArgs({ options: { platform: { type: 'string' } } });
const OUT = join(import.meta.dir, '../dist', values.platform ? 'release-smoke' : 'release');

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

const sums: string[] = [];
for (const { key, binary } of compiledBinaries(values.platform)) {
  const windows = key.startsWith('win32-');
  const archive = `confidence-${key}.${windows ? 'zip' : 'tar.gz'}`;
  const file = join(OUT, archive);
  if (windows) await $`zip -qj ${file} ${binary}`;
  else await $`tar -czf ${file} -C ${dirname(binary)} ${basename(binary)}`;
  const hash = new Bun.CryptoHasher('sha256').update(await Bun.file(file).bytes()).digest('hex');
  sums.push(`${hash}  ${archive}\n`);
}
await Bun.write(join(OUT, 'SHA256SUMS'), sums.join(''));
console.log(`Archived ${sums.length} binaries into ${OUT}`);
