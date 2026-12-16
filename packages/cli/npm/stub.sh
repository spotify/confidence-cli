# Stands in for the native binary until install.cjs replaces it. No shebang, so
# npm's Windows cmd-shim runs bin/confidence.exe directly once it is replaced;
# a shell runs this file with sh in the meantime.
#
# The postinstall didn't run (--ignore-scripts, or npm waiting for install
# scripts to be approved), so run the native binary through cli-wrapper.cjs.
if command -v node >/dev/null 2>&1; then
  self=$(node -e 'process.stdout.write(require("fs").realpathSync(process.argv[1]))' "$0") &&
    exec node "$(dirname "$self")/../cli-wrapper.cjs" "$@"
fi
echo "Error: the Confidence CLI native binary is not installed, and Node.js was not found to run it." >&2
echo "Reinstall @spotify-confidence/cli and allow its postinstall script:" >&2
echo "  npm install -g @spotify-confidence/cli --foreground-scripts" >&2
exit 1
