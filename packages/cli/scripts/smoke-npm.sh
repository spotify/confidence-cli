#!/usr/bin/env bash
set -euo pipefail

platform=$(node -p 'require("./npm/platform.cjs").platformKey()')
version=$(node -p 'require("./package.json").version')
bun scripts/pack-npm.ts --platform="$platform"
packages=$PWD/dist/npm-smoke
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
cd "$tmp"
export npm_config_cache="$PWD/cache"
npm pack --loglevel=error "$packages/cli-$platform" "$packages/cli" "$packages/quickstart"
for mode in normal fallback; do
  mkdir "$mode"
  (
    cd "$mode"
    echo '{}' > package.json
    if [[ $mode == fallback ]]; then export npm_config_ignore_scripts=true; fi
    npm install --offline --no-audit --no-fund ../*.tgz
    node -e '
      const assert = require("node:assert/strict");
      const cli = require("@spotify-confidence/cli/package.json");
      const alias = require("@spotify-confidence/quickstart/package.json");
      assert.equal(alias.dependencies[cli.name], "^" + cli.version);
      assert.equal(cli.optionalDependencies[cli.name + "-" + process.argv[1]], cli.version);
    ' "$platform"
    test "$(node_modules/.bin/confidence --version)" = "$version"
    node_modules/.bin/confidence --help > /dev/null
    node_modules/.bin/confidence-quickstart --help > help.txt
    grep -q 'confidence quickstart' help.txt
    if [[ $mode == normal && $platform != win32-* ]]; then
      cmp node_modules/@spotify-confidence/cli/bin/confidence "node_modules/@spotify-confidence/cli-$platform/confidence"
    fi
  )
done
