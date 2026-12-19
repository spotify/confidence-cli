#!/bin/sh
# Installs the Confidence CLI, a single native binary that needs no Node.js.
#
#   curl -fsSL https://raw.githubusercontent.com/spotify/confidence-cli/main/install.sh | sh
#
# CONFIDENCE_VERSION      a CLI version such as 2.2.0 (default: the latest)
# CONFIDENCE_INSTALL_DIR  where to put `confidence` (default: ~/.local/bin)
set -eu

REPO="spotify/confidence-cli"
INSTALL_DIR="${CONFIDENCE_INSTALL_DIR:-$HOME/.local/bin}"

fail() {
  echo "error: $*" >&2
  exit 1
}

need() {
  command -v "$1" >/dev/null 2>&1 || fail "$1 is required"
}

need curl
need tar
need uname

case "$(uname -s)" in
  Darwin) os=darwin ;;
  Linux) os=linux ;;
  *) fail "unsupported OS $(uname -s). On Windows, download confidence-win32-x64.zip from https://github.com/$REPO/releases" ;;
esac

case "$(uname -m)" in
  x86_64 | amd64) cpu=x64 ;;
  arm64 | aarch64) cpu=arm64 ;;
  *) fail "unsupported CPU $(uname -m)" ;;
esac

# An x64 shell under Rosetta 2 on Apple Silicon: the arm64 binary runs natively.
if [ "$os" = darwin ] && [ "$cpu" = x64 ] && [ "$(sysctl -n sysctl.proc_translated 2>/dev/null || echo 0)" = 1 ]; then
  cpu=arm64
fi

libc=""
if [ "$os" = linux ] && { [ -f /etc/alpine-release ] || ldd --version 2>&1 | grep -qi musl; }; then
  libc="-musl"
fi

platform="$os-$cpu$libc"
archive="confidence-$platform.tar.gz"
releases="https://github.com/$REPO/releases/download"

if [ -n "${CONFIDENCE_VERSION:-}" ]; then
  tag="cli-v${CONFIDENCE_VERSION#v}"
else
  # Release-please creates tags before uploads finish. Only select a stable
  # CLI release with both files, never a quickstart or half-uploaded release.
  assets=$(curl -fsSL --proto '=https' "https://api.github.com/repos/$REPO/releases?per_page=50") ||
    fail "could not look up the latest release"
  tag=$(printf '%s' "$assets" | tr '"' '\n' | awk -F/ -v base="$releases/" -v archive="$archive" '
    $0 == "prerelease" { getline; stable = ($0 ~ /:[[:space:]]*false/); next }
    stable && index($0, base) == 1 && $(NF-1) ~ /^cli-v[0-9]+\.[0-9]+\.[0-9]+$/ {
      tag = $(NF-1)
      if ($NF == archive) binary[tag] = 1
      if ($NF == "SHA256SUMS") sums[tag] = 1
      if (binary[tag] && sums[tag]) { print tag; exit }
    }')
  [ -n "$tag" ] || fail "no complete CLI release found for $platform"
fi

base="$releases/$tag"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

echo "Downloading Confidence CLI ${tag#cli-v} for $platform..."
curl -fsSL --proto '=https' -o "$tmp/$archive" "$base/$archive" || fail "no download for $platform in $tag"
curl -fsSL --proto '=https' -o "$tmp/SHA256SUMS" "$base/SHA256SUMS" || fail "could not download checksums"

expected=$(awk -v archive="$archive" '$2 == archive { print $1 }' "$tmp/SHA256SUMS")
[ -n "$expected" ] || fail "no checksum for $archive"
if command -v sha256sum >/dev/null 2>&1; then
  actual=$(sha256sum "$tmp/$archive" | cut -d ' ' -f 1)
else
  actual=$(shasum -a 256 "$tmp/$archive" | cut -d ' ' -f 1)
fi
[ "$actual" = "$expected" ] || fail "checksum mismatch for $archive"

tar -xzf "$tmp/$archive" -C "$tmp"
mkdir -p "$INSTALL_DIR"
# Stage in INSTALL_DIR so the final mv is an atomic rename on the same filesystem (avoids ETXTBSY on Linux).
staged=$(mktemp "$INSTALL_DIR/.confidence.XXXXXX")
trap 'rm -rf "$tmp"; rm -f "$staged"' EXIT
cp "$tmp/confidence" "$staged"
chmod 755 "$staged"
version=$("$staged" --version) || fail "downloaded binary could not run"
[ ! -d "$INSTALL_DIR/confidence" ] || fail "$INSTALL_DIR/confidence is a directory"
mv -f "$staged" "$INSTALL_DIR/confidence"

echo "Installed $version to $INSTALL_DIR/confidence"
case ":$PATH:" in
  *":$INSTALL_DIR:"*) ;;
  *) echo "Add $INSTALL_DIR to your PATH to run \`confidence\`." ;;
esac
