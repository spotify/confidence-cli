# Changelog

## [1.12.0](https://github.com/spotify/confidence-cli/compare/quickstart-v1.11.0...quickstart-v1.12.0) (2026-12-23)


### Features

* **telemetry:** respect DO_NOT_TRACK, save the choice, and report command results ([#197](https://github.com/spotify/confidence-cli/issues/197)) ([a66d556](https://github.com/spotify/confidence-cli/commit/a66d556763d5b63ff45c1fd33e2157d5e9a76573))

## [1.11.0](https://github.com/spotify/confidence-cli/compare/quickstart-v1.10.1...quickstart-v1.11.0) (2026-12-23)


### Features

* **quickstart:** sign in and sign up with the device flow ([#195](https://github.com/spotify/confidence-cli/issues/195)) ([c7becb8](https://github.com/spotify/confidence-cli/commit/c7becb81198939a26f0c23da82b4ae2c9c5d347e))

## [1.10.1](https://github.com/spotify/confidence-cli/compare/quickstart-v1.10.0...quickstart-v1.10.1) (2026-12-18)


### Bug Fixes

* **core:** stop passing the access token to IDE agents ([#165](https://github.com/spotify/confidence-cli/issues/165)) ([40c1dfe](https://github.com/spotify/confidence-cli/commit/40c1dfef939f519dbffc6b68dd325df9564940fd))

## [1.10.0](https://github.com/spotify/confidence-cli/compare/quickstart-v1.9.1...quickstart-v1.10.0) (2026-12-10)


### Features

* **core:** identify the CLI in a User-Agent on Confidence API requests ([#161](https://github.com/spotify/confidence-cli/issues/161)) ([ddfe6fa](https://github.com/spotify/confidence-cli/commit/ddfe6fac5adf1d201888e249aad315df60fc5ea3))


### Bug Fixes

* **quickstart:** make git optional in the system check ([#167](https://github.com/spotify/confidence-cli/issues/167)) ([3d82a62](https://github.com/spotify/confidence-cli/commit/3d82a6290df3f49da2629ae5add86148772eb2f5))

## [1.9.1](https://github.com/spotify/confidence-cli/compare/quickstart-v1.9.0...quickstart-v1.9.1) (2026-12-07)


### Bug Fixes

* **deps:** patch cross-spawn and minimatch advisories ([#159](https://github.com/spotify/confidence-cli/issues/159)) ([a54e6ec](https://github.com/spotify/confidence-cli/commit/a54e6ec8ba1462dea354366a9200769c25f69181))

## [1.9.0](https://github.com/spotify/confidence-cli/compare/quickstart-v1.8.0...quickstart-v1.9.0) (2026-12-07)


### Features

* add Grok Build (formerly Cursor) as an IDE integration ([#140](https://github.com/spotify/confidence-cli/issues/140)) ([f1b76f1](https://github.com/spotify/confidence-cli/commit/f1b76f18d78bea5479a2df35f9111429de9db12f))
* add signup command and account creation ([#138](https://github.com/spotify/confidence-cli/issues/138)) ([7094776](https://github.com/spotify/confidence-cli/commit/7094776bdda413f298014a0501e5407390639d61))

## [1.8.0](https://github.com/spotify/confidence-cli/compare/quickstart-v1.7.0...quickstart-v1.8.0) (2026-12-01)


### Features

* **cli:** autorun login for authed commands ([#118](https://github.com/spotify/confidence-cli/issues/118)) ([7af60eb](https://github.com/spotify/confidence-cli/commit/7af60eb48af3722a28f96d3fba4896f925ceb675))
* implement `--no-color`, `--dry-run`, and `--debug` flags ([#119](https://github.com/spotify/confidence-cli/issues/119)) ([4596f66](https://github.com/spotify/confidence-cli/commit/4596f6655278683277d27b865804842c9e1cb624))

## [1.7.0](https://github.com/spotify/confidence-cli/compare/quickstart-v1.6.0...quickstart-v1.7.0) (2026-10-09)


### Features

* add quickstart alias for cli ([#84](https://github.com/spotify/confidence-cli/issues/84)) ([f0321b1](https://github.com/spotify/confidence-cli/commit/f0321b12a6ac8c9c20fcc3751431099001cd8c80))
* handle incompatible SDK for session recordings ([#87](https://github.com/spotify/confidence-cli/issues/87)) ([f595833](https://github.com/spotify/confidence-cli/commit/f5958330a4e9dcac6438e00632465ff29f9dd901))
* improve screen sequence ([#89](https://github.com/spotify/confidence-cli/issues/89)) ([fc9cb00](https://github.com/spotify/confidence-cli/commit/fc9cb0002f6956d9d5d87ebc265907d6a817fae5))
* introduce `--features` flag and move goal selection after auth ([#81](https://github.com/spotify/confidence-cli/issues/81)) ([25aec8f](https://github.com/spotify/confidence-cli/commit/25aec8f36c8e0aebeb9146c511aa666b0c6b6641))
* introduce `mcp` commands ([#94](https://github.com/spotify/confidence-cli/issues/94)) ([2a54476](https://github.com/spotify/confidence-cli/commit/2a54476ae0c6dd5b9abf5404e53f7756e2e898bd))
* introduce quality-of-life commands and flags, update docs ([#101](https://github.com/spotify/confidence-cli/issues/101)) ([5d2ebdc](https://github.com/spotify/confidence-cli/commit/5d2ebdc8e5ac4c4ca3bd0ee551c7da534b92a735))
* **quickstart:** adjust welcome screen content when features preset ([#113](https://github.com/spotify/confidence-cli/issues/113)) ([d8b5395](https://github.com/spotify/confidence-cli/commit/d8b5395fa59aa896776f07e09af6d4c9c3dca073))
* save IDE in config when selected during quickstart ([#91](https://github.com/spotify/confidence-cli/issues/91)) ([f3a9bbf](https://github.com/spotify/confidence-cli/commit/f3a9bbf52c2319c5a15b29219f2cf23dabd24252))
* scaffold Confidence CLI package ([#79](https://github.com/spotify/confidence-cli/issues/79)) ([9d130dd](https://github.com/spotify/confidence-cli/commit/9d130dd4f003394a705992a7cca7c953c20af253))


### Bug Fixes

* adjust MCP installation scope for Claude ([#109](https://github.com/spotify/confidence-cli/issues/109)) ([d38ea79](https://github.com/spotify/confidence-cli/commit/d38ea796dfc8d2864cb003d0137d1527dffa359e))
* align CLI copy with Spotify writing guide and Confidence UI ([#77](https://github.com/spotify/confidence-cli/issues/77)) ([841da3d](https://github.com/spotify/confidence-cli/commit/841da3d42a5fb4007a3b41fc72bd272053bb10b4))
* **cli:** fix various issues found during bugbash ([#112](https://github.com/spotify/confidence-cli/issues/112)) ([6b94c80](https://github.com/spotify/confidence-cli/commit/6b94c80d1e3b1d10c537f3010845bc06c22559af))
* ensure skills are primary source for integration guidance ([#85](https://github.com/spotify/confidence-cli/issues/85)) ([cc5703f](https://github.com/spotify/confidence-cli/commit/cc5703fafdd3f2fa6f9fcf90c941dfae4a19634c))
