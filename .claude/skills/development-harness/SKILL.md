---
name: development-harness
description: Quality gates, commit conventions, pre-commit hooks, and CI/CD processes for the Confidence CLI monorepo
version: '0.4'
---

# Development Harness

Quality gates, commit conventions, and CI/CD for the monorepo.

## Quality Harness

Run `bun run qa` before committing and pushing — it runs typecheck + lint + test. Use `bun run lint:fix` to auto-fix lint problems and formatting.

The pre-commit hook (Husky) runs `bun lint --no-script --threads=4 --max-warnings 0 --staged --fix` and `bun fmt --no-script --staged` on every commit.

## Commit Conventions

All commits follow [Conventional Commits](https://www.conventionalcommits.org/), enforced by a `commit-msg` hook via commitlint.

```
<type>(<optional scope>): <description>
```

Types: `feat` (minor bump), `fix` (patch bump), `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`. Append `!` for breaking changes (major bump).

```
feat(cli): add whoami command
fix(frameworks): correct Next.js detection for app router
refactor(core): extract shared types to lib module
```

## CI/CD

**PR checks**: `ci.yml` (typecheck + lint + test + e2e) and `pr.yml` (Conventional Commit PR title). All must pass before merging.

**Release** (`.github/workflows/release.yml`): release-please opens a PR on `main` with changelog + version bumps. Merging the Release PR triggers GitHub Release + npm publish. No manual version bumping — versions are derived from commit messages.

npm publishing uses trusted publishing (OIDC); no `NPM_TOKEN` needed.
