# Offline play

Use a dedicated public HTTPS origin for each game. Keep the default launch fallback for games requiring login. The offline worker needs the root scope and an anonymous, self-contained HTML entry. Frameworks can build a separate static client entry from the same gameplay components without including server routes or session data.

Add this field to the game configuration.

```json
{
  "offline": {
    "enabled": true,
    "assets": ["."],
    "pages": { "/": "index.html", "/practice": "practice.html" },
    "exclude": ["trailers", "staff"],
    "revisions": ["v"],
    "modes": { "solo": "offline", "rooms": "online" }
  }
}
```

Run the normal SDK build. Then run `web-games-sdk offline game.json dist` after the final bundler and asset transformations. Pass the public output directory, e.g. `dist/client`. Use `--check` to catch stale outputs. Deploy game-sw.js, offline-sw.js and all generated offline-\*.bin files together. The CLI owns those generated filenames. Use only public assets in the selected directories. Inspect the manifest before publishing. Do not include personal data, secrets, private content, live endpoints or unreleased answers. Only HTML explicitly listed under pages is packed. Pass document security policies under `offline.headers` when your host sets them on HTML.

The classic worker verifies anonymous, content-addressed packs, reuses unchanged packs, and waits for old tabs to close before switching. It does not replace a live denial, capture runtime responses, cache room traffic or replay moves. A cached response is only used if fetching a listed resource fails. Keep gameplay routes explicit. Only use revision parameters for static assets whose contents are independent of the parameter. Browser eviction can remove local data. Keep player saves separate and offer backups where appropriate.

Static builds with managed HTML include the observer. Otherwise load the generated game-offline.js once or import `mountOffline` from the offline subpath and pass the modes object. Subscribe with `window.gameOffline.onChange(state => render(state))`. The returned function unsubscribes. The status is checking, downloading, ready or unavailable. Use completed and total for progress. A waiting update can be downloading while ready still describes the current release.

Use `isReady()` before promising cold starts and `canPlay(mode)` for launch choices. Connectivity is a hint. Use `reportOnline(boolean)` with your own reachability checks, allow retries, and let an active local game continue through connection changes. Call `check()` to repair missing packs and `destroy()` when unmounting a custom observer. Keep matchmaking, scores and ranked replays server-authoritative. Respect consent and let players retry failed submissions explicitly.
