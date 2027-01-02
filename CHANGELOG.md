# Changelog

## 0.19.0

- Give the language popup a shared SVG X with a 44 × 44 touch target and a localized accessible name. The button mirrors in RTL. [Update popup themes](docs/localization.md#upgrading-the-close-button-in-019) to remove footer spacing and duplicate icons.

## 0.18.0

- Add opt-in [offline play](docs/offline.md) with verified public asset packs, versioned updates, repair, per-mode availability and a post-build CLI. Existing registrations, launch fallbacks and saves stay unchanged unless enabled.

## 0.17.0

- Add optional [power controls](docs/power.md) for idle rendering, a local battery saver setting, foreground polling and audio suspension. Existing games keep their behavior until they opt in.

## 0.16.0

- Add opt-in [Back navigation](docs/navigation.md) for browser games, including native dialogs, nested overlays, match replays, React and static ESM. The game decides how to pause, save or confirm leaving. Home retains ordinary browser navigation.

## 0.15.0

- Add an opt-in home screen invitation for analytics in 24 languages. A completed round queues the prompt after the configured start threshold. It waits for a quiet home screen and never grants recording permission.
- Export `mountHomeInvitation` from the discovery module for hosts with independent preference stores.

## 0.14.0

- Add optional localized replay disclosure, a policy link, scoped consent and a lazy PostHog replay bundle. Older grants remain analytics-only.

## 0.13.0

- Add [seeded single-elimination tournaments](docs/tournament.md) with validated, serializable rounds and replayable simulation streams.
- Allow games to define an optional finite set of measurement events and values. Milestones require advanced consent.

## 0.12.0 — 2026-12-26

- Add replaceable counters and measurement providers, regional defaults, per-round outcomes and a separate replay consent control. Existing integrations keep their original defaults.
- Separate the lazy PostHog browser adapter from consent and game lifecycle handling.

## 0.11.1 — 2026-12-26

- Allow games to omit friend matches and mixed legacy totals from the history panel with `friends={false}`. Existing panels keep their defaults.

## 0.11.0 — 2026-12-26

- Offer optional, localized analytics at intermissions with a configurable play threshold. Remember refusals and honor browser signals.
- Support lazy, first-party loading of the official PostHog browser client with a fixed event allowlist and no replay. See [integration notes](docs/platform.md).

## 0.10.0 — 2026-12-26

- Add [device match history](docs/history.md) with idempotent imports, independent public, friend, local and CPU records, filtered win rates and streaks.
- Add an optional localized React history view with game-rendered replay frames, playback and step controls.

## 0.9.0 — 2026-12-26

- Add optional [one-on-one matchmaking](docs/rooms.md#one-on-one-matchmaking) with a transactional D1 queue, private invitations, expiring seats and two-player rematches.
- Add browser helpers for canonical room links, native sharing and clipboard fallback.

## 0.8.2 — 2026-12-26

- Ship [local SVG flags](docs/localization.md#flags-without-a-popup) and native names for all twelve languages. Games can replace individual flags or hide them.
- Add an optional [language popup](docs/localization.md#a-language-popup-with-your-own-button) for game-owned buttons, React and CLI pages. Games supply the theme and placement. Existing select controls and saved choices continue to work.
- Show a themed switcher in the Starlight React example with all twelve languages.

## 0.8.1 — 2026-12-25

- Add an optional badge gallery. Players can preview upgrades, follow one goal and wear a different earned badge on the home screen.
- Support seal and crystal frames, a crown for the final tier and localized controls in twelve languages. Existing achievement records supply the starting tier.

## 0.8.0 — 2026-12-25

- Add optional [achievements](docs/achievements.md) with seven progress rules, escalating tiers, unlock events, a tracked goal and a per-game save slot. Import existing records silently and batch reports for one action.
- Ship a customizable medal gallery, a live tracker, queued notices and a run summary. Shared labels cover twelve languages including Hebrew and Arabic.
- Add a React hook and opt-in CLI assets with integrity checks. Existing games can keep their original save keys and skip the new assets.

## 0.7.1 — 2026-12-25

- Load an optional local text catalog for the selected language. The original page stays usable if loading fails.
- Translate numeric messages and combinations of known phrases. Preserve player text, controls and saves when switching languages.
- Expose the active text lookup for game renderers and announce when a catalog is ready.

## 0.7.0 — 2026-12-25

- Add Italian, Russian, Korean and Simplified Chinese to the shared dictionaries. All twelve languages include the installer and feedback forms.
- Add an optional page language picker for HTML and framework games. It supports browser preferences, saved overrides, returning to automatic mode, right-to-left text and language changes without restarting a game.
- Generate a language bundle only on request. The CLI checks its integrity and the audit reports language integration.
- Run a compatibility check against the previous stable npm SDK during CI and before publication. Open existing progress, settings and language preferences, verify read-only behavior and test stale-tab protection through migration.

## 0.6.0 — 2026-12-25

- Read and write existing text and JSON saves without changing their keys. Add validated save slots with explicit migrations, stale-write checks and protection for newer versions.
- Add persistent toggles with custom encodings, accessible settings controls and an optional native dialog.
- Share lazy Web Audio setup, gain, mute, resume and teardown. Games can keep their own effects and mixing.
- Expose independent saves, settings, audio and player imports. Add optional static player bundles and audit detection.

## 0.5.0 — 2026-12-25

- Add optional privacy controls with separate choices for anonymous starts and detailed analytics. Support previous preferences, production origins and cross-tab changes.
- Add typed play transitions and lifecycle callbacks for visibility, browser history, freezing and connectivity. Add opt-in installation via `#install`.
- Share a build plan across the CLI, static HTML and framework apps. Generate optional navigation, page metadata and ordered browser scripts.
- Add a read-only `web-games-sdk audit` command for comparing source wiring, versions and generated assets across games. Use `--json --strict` for CI.
- Keep existing CLI syntax and opt-in discovery. Support explicit alternate paths, start events and a fixed support-click event.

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
