# Changelog

## [2.4.0](https://github.com/spotify/confidence-cli/compare/cli-v2.3.0...cli-v2.4.0) (2026-12-23)


### Features

* **telemetry:** respect DO_NOT_TRACK, save the choice, and report command results ([#197](https://github.com/spotify/confidence-cli/issues/197)) ([a66d556](https://github.com/spotify/confidence-cli/commit/a66d556763d5b63ff45c1fd33e2157d5e9a76573))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @spotify-confidence/quickstart bumped to 1.12.0

## [2.3.0](https://github.com/spotify/confidence-cli/compare/cli-v2.2.0...cli-v2.3.0) (2026-12-23)


### Features

* **cli:** sign in to the CLI with the device flow ([#185](https://github.com/spotify/confidence-cli/issues/185)) ([2b321dc](https://github.com/spotify/confidence-cli/commit/2b321dc65fefbfe070ef45604ec905f254b47668))
* **quickstart:** sign in and sign up with the device flow ([#195](https://github.com/spotify/confidence-cli/issues/195)) ([c7becb8](https://github.com/spotify/confidence-cli/commit/c7becb81198939a26f0c23da82b4ae2c9c5d347e))
* **signup:** create a workspace from the terminal with two device sign-ins ([#186](https://github.com/spotify/confidence-cli/issues/186)) ([14068ad](https://github.com/spotify/confidence-cli/commit/14068ad0b52b36e95d15c9f8ca35486ba1b8fcd5))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @spotify-confidence/quickstart bumped to 1.11.0

## [2.2.0](https://github.com/spotify/confidence-cli/compare/cli-v2.1.0...cli-v2.2.0) (2026-12-18)


### Features

* **cli:** add clients credentials prewarm command ([#181](https://github.com/spotify/confidence-cli/issues/181)) ([08c694d](https://github.com/spotify/confidence-cli/commit/08c694d38c64fec1a87f6f313062304327edb5df))


### Bug Fixes

* **core:** stop passing the access token to IDE agents ([#165](https://github.com/spotify/confidence-cli/issues/165)) ([40c1dfe](https://github.com/spotify/confidence-cli/commit/40c1dfef939f519dbffc6b68dd325df9564940fd))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @spotify-confidence/quickstart bumped to 1.10.1

## [2.1.0](https://github.com/spotify/confidence-cli/compare/cli-v2.0.1...cli-v2.1.0) (2026-12-10)


### Features

* **cli:** send variant values and schema on flags create and update ([322ba01](https://github.com/spotify/confidence-cli/commit/322ba0116cdd06843f21a0473807b2ea952cd952))
* **core:** identify the CLI in a User-Agent on Confidence API requests ([#161](https://github.com/spotify/confidence-cli/issues/161)) ([ddfe6fa](https://github.com/spotify/confidence-cli/commit/ddfe6fac5adf1d201888e249aad315df60fc5ea3))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @spotify-confidence/quickstart bumped to 1.10.0

## [2.0.1](https://github.com/spotify/confidence-cli/compare/cli-v2.0.0...cli-v2.0.1) (2026-12-07)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @spotify-confidence/quickstart bumped to 1.9.1

## [2.0.0](https://github.com/spotify/confidence-cli/compare/cli-v1.2.0...cli-v2.0.0) (2026-12-07)


### ⚠ BREAKING CHANGES

* **cli:** recordings policy create and rule add print the created resource instead of the MCP's text summary, and --dry-run prints the REST request instead of the MCP payload.
* **cli:** confidence flags resolve is removed.

### Features

* add Grok Build (formerly Cursor) as an IDE integration ([#140](https://github.com/spotify/confidence-cli/issues/140)) ([f1b76f1](https://github.com/spotify/confidence-cli/commit/f1b76f18d78bea5479a2df35f9111429de9db12f))
* add signup command and account creation ([#138](https://github.com/spotify/confidence-cli/issues/138)) ([7094776](https://github.com/spotify/confidence-cli/commit/7094776bdda413f298014a0501e5407390639d61))
* **cli:** add clients list/get and clients credentials list ([#155](https://github.com/spotify/confidence-cli/issues/155)) ([824cfc1](https://github.com/spotify/confidence-cli/commit/824cfc1f21d951368de6f72f1bb940547c3906d1))
* **cli:** add data and warehouse commands on the Metrics API ([#122](https://github.com/spotify/confidence-cli/issues/122)) ([c00d223](https://github.com/spotify/confidence-cli/commit/c00d22379afc2823d75de205f274a078da89603e))
* **cli:** add recordings policy update/delete and rule delete/reorder commands ([#158](https://github.com/spotify/confidence-cli/issues/158)) ([b5243d8](https://github.com/spotify/confidence-cli/commit/b5243d88ea3c6b331d4411af80cd673a11a937c7))
* **cli:** call the Events REST API directly for events commands ([#147](https://github.com/spotify/confidence-cli/issues/147)) ([2ff9243](https://github.com/spotify/confidence-cli/commit/2ff9243dbe2fbce5f15436d4406fc773abace3f2))
* **cli:** call the Flags REST API directly for flags create, toggle and target ([#148](https://github.com/spotify/confidence-cli/issues/148)) ([5fe7f5c](https://github.com/spotify/confidence-cli/commit/5fe7f5cc0565ceb0ef6a8658d662f6318942119b))
* **cli:** call the Flags REST API directly for recordings targeting-key commands ([#150](https://github.com/spotify/confidence-cli/issues/150)) ([5acfdf4](https://github.com/spotify/confidence-cli/commit/5acfdf46a793c670f759fd991870aaef6b9afe8d))
* **cli:** call the Recording REST API for recordings policy and rule commands ([#157](https://github.com/spotify/confidence-cli/issues/157)) ([9630528](https://github.com/spotify/confidence-cli/commit/9630528e74b60dcf585c1b651a8be99ff1953f27))
* **cli:** call the REST APIs directly for warehouse setup commands ([#149](https://github.com/spotify/confidence-cli/issues/149)) ([1d7042d](https://github.com/spotify/confidence-cli/commit/1d7042dfd43e09a6b4cc15145edd4d35b5616881))
* **cli:** remove the flags resolve command ([#146](https://github.com/spotify/confidence-cli/issues/146)) ([c1d2068](https://github.com/spotify/confidence-cli/commit/c1d206863b5402219d8e5a42feff1abc1fe81c0d))
* **cli:** search docs through the docs site and read them from static files, without login ([#151](https://github.com/spotify/confidence-cli/issues/151)) ([c764a0c](https://github.com/spotify/confidence-cli/commit/c764a0cb091e07d115d3c45b1241105a4a604473))
* **core:** make apiRequest cancellable and safe on unreadable responses ([#144](https://github.com/spotify/confidence-cli/issues/144)) ([3bea6ff](https://github.com/spotify/confidence-cli/commit/3bea6ffdd2c821d80d3ecaa1120345193f376179))


### Bug Fixes

* **cli:** send no telemetry on --dry-run ([#145](https://github.com/spotify/confidence-cli/issues/145)) ([0482912](https://github.com/spotify/confidence-cli/commit/04829123f03a81c56c1ccdfe47adf9707784879b))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @spotify-confidence/quickstart bumped to 1.9.0

## [1.2.0](https://github.com/spotify/confidence-cli/compare/cli-v1.1.0...cli-v1.2.0) (2026-12-01)


### Features

* **cli:** autorun login for authed commands ([#118](https://github.com/spotify/confidence-cli/issues/118)) ([7af60eb](https://github.com/spotify/confidence-cli/commit/7af60eb48af3722a28f96d3fba4896f925ceb675))
* implement `--no-color`, `--dry-run`, and `--debug` flags ([#119](https://github.com/spotify/confidence-cli/issues/119)) ([4596f66](https://github.com/spotify/confidence-cli/commit/4596f6655278683277d27b865804842c9e1cb624))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @spotify-confidence/quickstart bumped to 1.8.0

## [1.1.0](https://github.com/spotify/confidence-cli/compare/cli-v1.0.0...cli-v1.1.0) (2026-10-09)


### Features

* add quickstart alias for cli ([#84](https://github.com/spotify/confidence-cli/issues/84)) ([f0321b1](https://github.com/spotify/confidence-cli/commit/f0321b12a6ac8c9c20fcc3751431099001cd8c80))
* **cli:** introduce `docs` commands ([#105](https://github.com/spotify/confidence-cli/issues/105)) ([6d191c9](https://github.com/spotify/confidence-cli/commit/6d191c935134017e67cb355bd6b1a24c56b5f34a))
* **cli:** introduce `events` commands ([#97](https://github.com/spotify/confidence-cli/issues/97)) ([00cd135](https://github.com/spotify/confidence-cli/commit/00cd1356a0338e1fbc567aa4f449b519029d1227))
* **cli:** introduce `flags` commands ([#99](https://github.com/spotify/confidence-cli/issues/99)) ([6a29662](https://github.com/spotify/confidence-cli/commit/6a29662ed3a8d9bf3133e3933e38f579129f7dcf))
* **cli:** introduce `migrate` commands ([#103](https://github.com/spotify/confidence-cli/issues/103)) ([318a585](https://github.com/spotify/confidence-cli/commit/318a585859a9607c0f0ff54116393f52857db543))
* **cli:** introduce `plugin` commands ([#102](https://github.com/spotify/confidence-cli/issues/102)) ([5bc6d97](https://github.com/spotify/confidence-cli/commit/5bc6d97709155cfe8194f19f8d4d9ad554382144))
* **cli:** introduce `recordings` commands ([#98](https://github.com/spotify/confidence-cli/issues/98)) ([d83032f](https://github.com/spotify/confidence-cli/commit/d83032ff2c1265c2971048b8b2542fba1b272d18))
* **cli:** introduce `sdk` commands ([#106](https://github.com/spotify/confidence-cli/issues/106)) ([7506356](https://github.com/spotify/confidence-cli/commit/75063566d44b09cbe6aec81978680ce9ded835c4))
* **cli:** introduce `warehouse` commands ([#111](https://github.com/spotify/confidence-cli/issues/111)) ([a99267e](https://github.com/spotify/confidence-cli/commit/a99267ecda82b0c9771d2b1b010763130b96c596))
* introduce `mcp` commands ([#94](https://github.com/spotify/confidence-cli/issues/94)) ([2a54476](https://github.com/spotify/confidence-cli/commit/2a54476ae0c6dd5b9abf5404e53f7756e2e898bd))
* introduce `setup` aliases for events, flags, and recordings ([#90](https://github.com/spotify/confidence-cli/issues/90)) ([3edecf8](https://github.com/spotify/confidence-cli/commit/3edecf885d075f1d9830f3c8dd4254c73f8aea5d))
* introduce quality-of-life commands and flags, update docs ([#101](https://github.com/spotify/confidence-cli/issues/101)) ([5d2ebdc](https://github.com/spotify/confidence-cli/commit/5d2ebdc8e5ac4c4ca3bd0ee551c7da534b92a735))
* save IDE in config when selected during quickstart ([#91](https://github.com/spotify/confidence-cli/issues/91)) ([f3a9bbf](https://github.com/spotify/confidence-cli/commit/f3a9bbf52c2319c5a15b29219f2cf23dabd24252))
* scaffold Confidence CLI package ([#79](https://github.com/spotify/confidence-cli/issues/79)) ([9d130dd](https://github.com/spotify/confidence-cli/commit/9d130dd4f003394a705992a7cca7c953c20af253))


### Bug Fixes

* adjust MCP installation scope for Claude ([#109](https://github.com/spotify/confidence-cli/issues/109)) ([d38ea79](https://github.com/spotify/confidence-cli/commit/d38ea796dfc8d2864cb003d0137d1527dffa359e))
* **cli:** fix various issues found during bugbash ([#112](https://github.com/spotify/confidence-cli/issues/112)) ([6b94c80](https://github.com/spotify/confidence-cli/commit/6b94c80d1e3b1d10c537f3010845bc06c22559af))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @spotify-confidence/quickstart bumped to 1.7.0
