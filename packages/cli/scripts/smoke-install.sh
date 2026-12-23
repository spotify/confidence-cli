#!/usr/bin/env bash
# Runs install.sh against this machine's binary, with a stub curl standing in for GitHub.
set -euo pipefail

platform=$(node -p 'require("./npm/platform.cjs").platformKey()')
version=$(node -p 'require("./package.json").version')
bun scripts/pack-downloads.ts --platform="$platform"
installer=$PWD/../../install.sh
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
export DOWNLOADS=$tmp/downloads TAG=cli-v$version
cp -R dist/release-smoke "$DOWNLOADS"

mkdir "$tmp/bin"
cat > "$tmp/bin/curl" <<'STUB'
#!/usr/bin/env bash
set -euo pipefail
while (($#)); do
  case "$1" in
    -o) out=$2; shift ;;
    https://*) url=$1 ;;
  esac
  shift
done
case "$url" in
  https://api.github.com/*) cat "$DOWNLOADS/releases.json" ;;
  "https://github.com/spotify/confidence-cli/releases/download/$TAG/"*) cp "$DOWNLOADS/${url##*/}" "$out" ;;
  *) echo "unexpected request: $url" >&2; exit 22 ;;
esac
STUB
chmod +x "$tmp/bin/curl"
export PATH="$tmp/bin:$PATH"

# Newest first: a quickstart release, a CLI release still uploading, a prerelease, then the right one.
node -e '
  const [tag, platform] = process.argv.slice(1);
  const release = (tag_name, prerelease, files) => ({
    tag_name,
    prerelease,
    assets: files.map((name) => ({
      name,
      browser_download_url: `https://github.com/spotify/confidence-cli/releases/download/${tag_name}/${name}`,
    })),
  });
  const files = [`confidence-${platform}.tar.gz`, "SHA256SUMS"];
  console.log(JSON.stringify([
    release("quickstart-v99.0.0", false, []),
    release("cli-v99.0.1", false, files.slice(0, 1)),
    release("cli-v99.0.0", true, files),
    release(tag, false, files),
  ]));
' "$TAG" "$platform" > "$DOWNLOADS/releases.json"

install() {
  env "$@" CONFIDENCE_INSTALL_DIR="$tmp/installed" sh "$installer"
}

for requested in "" "$version"; do
  rm -rf "$tmp/installed"
  install CONFIDENCE_VERSION="$requested"
  test "$("$tmp/installed/confidence" --version)" = "$version"
done

# A download that doesn't match its checksum is never installed.
rm -rf "$tmp/installed"
echo tampered >> "$DOWNLOADS/confidence-$platform.tar.gz"
if install CONFIDENCE_VERSION="$version" 2> "$tmp/error"; then
  echo "install.sh accepted a tampered download" >&2
  exit 1
fi
grep -q 'checksum mismatch' "$tmp/error"
test ! -e "$tmp/installed/confidence"
