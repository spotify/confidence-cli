import { execFileSync } from 'node:child_process';

for (const dir of process.argv.slice(2)) {
  const [pkg] = JSON.parse(execFileSync('npm', ['pack', dir, '--json'], { encoding: 'utf8' }));
  const name = pkg.name.replace('/', '%2f');
  const response = await fetch(`https://registry.npmjs.org/${name}/${pkg.version}`);
  if (response.status === 404) {
    execFileSync('npm', ['publish', `./${pkg.filename}`, '--provenance'], { stdio: 'inherit' });
    continue;
  }
  if (!response.ok) throw new Error(`Cannot check ${pkg.id}: HTTP ${response.status}`);

  const published = await response.json();
  if (!pkg.integrity || published.dist.integrity !== pkg.integrity) {
    throw new Error(`Published ${pkg.id} differs from the local tarball`);
  }
  console.log(`Skipping ${pkg.id}: identical tarball already published`);
}
