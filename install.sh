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

if [ -n "${CONFIDENCE_VERSION:-}" ]; then
  tag="cli-v${CONFIDENCE_VERSION#v}"
else
  # The repository also publishes quickstart releases, so GitHub's "latest" may not be the CLI.
  tag=$(curl -fsSL "https://api.github.com/repos/$REPO/releases?per_page=50" |
    grep -o '"tag_name": *"cli-v[^"]*"' | head -n 1 | sed 's/.*"\(cli-v[^"]*\)"/\1/') ||
    fail "could not look up the latest release"
  [ -n "$tag" ] || fail "no CLI release found"
fi

base="https://github.com/$REPO/releases/download/$tag"
archive="confidence-$platform.tar.gz"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

echo "Downloading Confidence CLI ${tag#cli-v} for $platform..."
curl -fsSL --proto '=https' -o "$tmp/$archive" "$base/$archive" || fail "no download for $platform in $tag"
curl -fsSL --proto '=https' -o "$tmp/SHA256SUMS" "$base/SHA256SUMS" || fail "could not download checksums"

expected=$(grep " $archive\$" "$tmp/SHA256SUMS" | cut -d ' ' -f 1)
[ -n "$expected" ] || fail "no checksum for $archive"
if command -v sha256sum >/dev/null 2>&1; then
  actual=$(sha256sum "$tmp/$archive" | cut -d ' ' -f 1)
else
  actual=$(shasum -a 256 "$tmp/$archive" | cut -d ' ' -f 1)
fi
[ "$actual" = "$expected" ] || fail "checksum mismatch for $archive"

tar -xzf "$tmp/$archive" -C "$tmp"
mkdir -p "$INSTALL_DIR"
mv "$tmp/confidence" "$INSTALL_DIR/confidence"
chmod 755 "$INSTALL_DIR/confidence"

echo "Installed $("$INSTALL_DIR/confidence" --version) to $INSTALL_DIR/confidence"
case ":$PATH:" in
  *":$INSTALL_DIR:"*) ;;
  *) echo "Add $INSTALL_DIR to your PATH to run \`confidence\`." ;;
esac
