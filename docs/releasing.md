# Releasing

Merging a release-please PR runs `.github/workflows/release.yml`:

1. **Build** (macOS runner): compiles every platform in
   `packages/cli/scripts/targets.ts` with Bun. `compile.ts` signs the macOS
   binaries ad hoc, with Bun's JIT entitlements (`packages/cli/scripts/entitlements.plist`), so
   they run on Apple Silicon.
2. **Package and attest** (Ubuntu): smoke-tests the cross-compiled Linux binary, packs the npm
   packages, builds `confidence-<platform>.tar.gz`/`.zip` and `SHA256SUMS`, and attaches a GitHub
   artifact attestation (Sigstore) for every file.
3. **Publish** with `npm publish --provenance` (platform packages, then `@spotify-confidence/cli`,
   then `@spotify-confidence/quickstart`). The GitHub download upload runs in parallel with npm.

For a partial failure, rerun the failed jobs against the same build artifacts. They skip identical
npm tarballs and GitHub assets and stop if an existing file cannot be verified or differs.

## Code signing

This repository holds no signing credentials. `compile.ts` signs macOS binaries with the hardened
runtime and a secure timestamp when `MACOS_SIGN_IDENTITY` names a Developer ID identity, for use
inside external signing pipelines.

Without external Developer ID / Authenticode signing, `npm` and `install.sh` installs work
normally (macOS only quarantines files downloaded by a browser), while a binary downloaded
directly through a browser warns on macOS (Gatekeeper) and Windows (SmartScreen).

## One-time npm setup

Register a `@spotify-confidence/cli-<platform>` package for every platform in `targets.ts` and configure trusted publishing for
this repository and workflow on each, as for `@spotify-confidence/cli`. If registration requires
an initial publication, use a separate prerelease version and tag, not the upcoming CLI version.

## Verifying a download

```bash
gh attestation verify confidence-darwin-arm64.tar.gz -R spotify/confidence-cli   # built by this repo's release workflow
shasum -a 256 -c SHA256SUMS --ignore-missing                                      # matches the published checksums
```
