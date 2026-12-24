# Changelog

## 0.4.2 — 2026-12-24

- Merging a version bump into `main` now creates a GitHub Release at the tested commit and publishes both npm packages at the same version.
- The workflow checks the lockfile and tag target, uses changelog entries for release notes and skips ordinary merges. Maintainers can retry an interrupted release.
- The SDK API is unchanged.

## 0.4.1 — 2026-12-24

- Publish both npm packages from the same GitHub Release, using one version and npm Trusted Publishing.
- Verify the two archives before publication and check their integrity on npm. A retry can complete an interrupted release.
- Update the installation and release guides. The SDK API is unchanged.

## 0.4.0 — 2026-12-24

First public release on [npm](https://www.npmjs.com/package/@rutmus/web-games-sdk/v/0.4.0) · [Source](https://github.com/rutmus/web-games-sdk/tree/e27600fb866c7020ec54c82542167aa9117652d6)

- Expose the browser, React, server, PWA, search, game information, discovery and PostHog modules under `@rutmus/web-games-sdk`.
- Add configurable storage and catalog navigation. Each game supplies its own branding, links, endpoints and provider settings.
- Use the `web-games-sdk` command, `WebGamesSDK` browser global and generic `game:preferences` and `game:start` events.
- Keep device details out of general feedback. Restrict room and feedback requests to the same origin.
- Support custom discovery ingestion origins, listener cleanup and checks for leftover measurement scripts.
- Include runnable demos, MIT terms, contribution and security policies, CI and an offline package installation check.
- Add optional language packs, per-game messages, plurals and live locale switching. The React integration includes `LanguageSelect` and `useI18n()`.
- Localize the SDK install and feedback dialogs. When using generated feedback, deploy the new `game-i18n.mjs` helper with the other generated files.
- Demonstrate eight languages in Starlight and show how player roles and move versions affect the room counter.
