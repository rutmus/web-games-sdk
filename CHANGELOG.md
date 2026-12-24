# Changelog

## 0.4.0 — Initial open-source edition

- Expose the browser, React, server, PWA, search, game information, discovery and PostHog modules under `@rutmus/web-games-sdk`.
- Add configurable storage and catalog navigation. Each game supplies its own branding, links, endpoints and provider settings.
- Use the `web-games-sdk` command, `WebGamesSDK` browser global and generic `game:preferences` and `game:start` events.
- Keep device details out of general feedback. Restrict room and feedback requests to the same origin.
- Support custom discovery ingestion origins, listener cleanup and checks for leftover measurement scripts.
- Include runnable demos, MIT terms, contribution and security policies, CI and an offline package installation check.

This version identifies the source tree. Registry publication is a separate step.
