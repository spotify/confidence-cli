#!/usr/bin/env bash
# Runs a compiled binary through a few commands that need no network or login.
set -euo pipefail
bin="$1"
"$bin" --version
"$bin" --help > /dev/null
"$bin" flags list --dry-run > /dev/null
