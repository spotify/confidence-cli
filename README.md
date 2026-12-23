<p align="center">
  <img src="assets/logo.svg" alt="Confidence" width="120" />
</p>

<h1 align="center">Confidence CLI</h1>

<p align="center">
  CLI tools for setting up and managing <a href="https://confidence.spotify.com">Confidence</a> feature flags, experiments, and integrations.
</p>

<p align="center">
  <a href="https://confidence.spotify.com/docs/introduction"><img alt="Docs" src="https://img.shields.io/badge/docs-confidence.spotify.com-6E56CF"></a>
  <a href="./LICENSE"><img alt="License" src="https://img.shields.io/badge/license-Apache--2.0-blue"></a>
</p>

## Packages

This monorepo contains two published packages:

| Package                                                    | Description                                                          |                                                                                                                                                         |
| ---------------------------------------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`@spotify-confidence/cli`](./packages/cli/)               | CLI for managing Confidence — flags, events, recordings, config, MCP | [![npm](https://img.shields.io/npm/v/@spotify-confidence/cli?color=informational)](https://www.npmjs.com/package/@spotify-confidence/cli)               |
| [`@spotify-confidence/quickstart`](./packages/quickstart/) | Interactive TUI wizard for first-time project setup                  | [![npm](https://img.shields.io/npm/v/@spotify-confidence/quickstart?color=informational)](https://www.npmjs.com/package/@spotify-confidence/quickstart) |

## Get Started

**Set up a new project** with the interactive wizard:

```bash
npx @spotify-confidence/quickstart
```

**Or install the CLI** for ongoing management:

```bash
curl -fsSL https://raw.githubusercontent.com/spotify/confidence-cli/main/install.sh | sh
# or: npm install -g @spotify-confidence/cli
confidence signup   # or `confidence login` if you have an account
confidence flags setup
```

The standalone binary runs without Node.js on macOS, Linux and Windows (x64 and arm64). On Windows, download the zip from [Releases](https://github.com/spotify/confidence-cli/releases) or use npm. The npm launcher uses Node.js on Windows and when install scripts are blocked, which is the default in npm 12 ([how to allow them](packages/cli/README.md#install)). `confidence-quickstart` always uses Node.js.

The wizard checks for Node.js when setting up JavaScript or TypeScript projects and when it can't identify the framework.

## Confidence AI Plugins

Prefer to manage the integration yourself? [confidence-ai-plugins](https://github.com/spotify/confidence-ai-plugins) provides standalone plugins that give AI agents the ability to manage feature flags, work with documentation, run migrations, and more — without the guided wizard flow.

## Documentation

- [Confidence docs](https://confidence.spotify.com/docs/introduction)
- [SDK integration guides](https://confidence.spotify.com/docs/sdks)
- [Migration guides](https://confidence.spotify.com/docs/migrations/overview)
- [OpenFeature standard](https://openfeature.dev)

## Community & Support

Found a bug or have a feature request? [Open an issue](https://github.com/spotify/confidence-cli/issues).

---

## Development

On Windows, clone with symlinks enabled so `CLAUDE.md` is not checked out as a copy (which breaks `bun fmt`):

```bash
git clone -c core.symlinks=true https://github.com/spotify/confidence-cli.git
```

If the repo is already cloned, run `git checkout -- CLAUDE.md` after `git config core.symlinks true`.

```bash
bun install                                           # Install all workspace deps (needs Bun: brew install oven-sh/bun/bun)
bun run --filter @spotify-confidence/quickstart try  # Run the wizard from source with Bun
bun run --filter @spotify-confidence/cli try         # Run the CLI from source with Bun
bun run test                                         # Run unit tests
bun run test:e2e                                     # Compile and test the binary (macOS/Linux, requires Node.js)
bun run lint                                         # bun lint + bun fmt --check
bun run typecheck                                    # TypeScript type checking
bun run qa                                           # Run all checks (typecheck + lint + test)
bun run build                                        # Native binary for this machine → packages/cli/dist/native/confidence
```

## License

[Apache License 2.0](./LICENSE)
