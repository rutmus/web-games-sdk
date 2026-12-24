# Build assets for a static game

The CLI generates files locally. Include the [MIT license](../LICENSE) with distributed SDK code. It does not upload them or configure a hosting service. Run it from a game that has the SDK installed.

## Generate the files

Create `game.json` outside the public directory. Place your own 192×192 and 512×512 PNG icons under `public`. The paths below assume the game is served at the root of its origin.

```json
{
  "id": "orbit",
  "name": "Orbit",
  "icon": "/icon-192.png",
  "icon512": "/icon-512.png",
  "accent": "#ffdc68",
  "panel": "#182442",
  "feedback": true,
  "seo": {
    "url": "https://orbit.example/",
    "description": "Guide your spacecraft through a field of moving moons.",
    "genre": "Arcade",
    "free": true
  }
}
```

Use your actual public address and description. Set `seo: false` to skip search generation for a private build. The host controls access. Put the following markup in `public/index.html` before running the CLI. Add your game code inside the body.

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <link rel="manifest" href="/site.webmanifest" />
    <script defer src="/game-viewport.js"></script>
    <script defer src="/install-game.js"></script>
    <style>
      main {
        min-height: var(--game-height, 100dvh);
      }
      .game-installed [data-install-game] {
        display: none;
      }
    </style>
  </head>
  <body>
    <main>
      <button data-install-game>Install</button>
      <button data-player-feedback="menu">Feedback</button>
      <!-- game-info -->
    </main>
    <script type="module">
      import { mountFeedback, submitTo } from '/game-feedback.mjs'
      mountFeedback({
        name: 'Orbit',
        icon: '/icon-192.png',
        submit: submitTo('/api/feedback'),
      })
    </script>
  </body>
</html>
```

```sh
npx web-games-sdk game.json public
npx web-games-sdk game.json public --check
```

The first command generates assets and fills the search and game information regions. The second checks for drift without writing files. An existing title or canonical tag can conflict with generation. Review the diff on a clean branch before using `--replace`, which allows replacing existing metadata and edited output. Keep user edits outside managed regions.

## What to serve

| Output                                                   | Purpose                                                                                                                    |
| -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `site.webmanifest`, `game-sw.js`                         | Install metadata and launch fallback                                                                                       |
| `game-viewport.js`, `install-game.js`                    | Standalone auto-start scripts. Omit both when using the equivalent features in `createGame` or `GameProvider`.             |
| `game-feedback.mjs`, `game-options.mjs`, `game-i18n.mjs` | Feedback UI for `feedback: true` or `"server"`. Bring a [submission endpoint](integration.md).                             |
| `game-posthog.mjs`                                       | Additional adapter only with `feedback: "posthog"`. You supply the survey and ingestion configuration.                     |
| `sitemap.xml`, `robots.txt`, HTML regions                | [Search and information](search.md) for public builds                                                                      |
| `game-discovery.js`                                      | Optional measurement script. Contains the public ingestion token only when measurement is configured.                      |
| `web-games-sdk.json`                                     | Build record with SDK version, game ID and output hashes. Keep it with your build artifacts. The runtime does not need it. |

When no `index.html` exists, the CLI emits `game-head.html` and `game-info.html` for inclusion in server-rendered pages. Use the fragments once. Exclude them from public routes. When disabling features, remove obsolete assets from the build and any deployed copies. The CLI refuses to leave previously generated measurement or feedback scripts behind silently.

## Installation details

Use HTTPS or localhost. Set `shortName`, `theme`, `background` or `maskable` if needed. Use six-digit hex colors and absolute same-origin paths without query strings or fragments. A maskable icon must tolerate cropping.

For `/arcade/`, set `start` to `/arcade/` and `worker` to `/arcade/game-sw.js`. Serve the output directory at `/arcade/`. Prefix the script, manifest and icon paths accordingly. Merge the sitemap and robots rules at the origin root if games share a host. Give workers distinct scopes and cache names. The launch worker caches the public icon and shows a reconnect screen for offline launches. Gameplay and API responses stay outside the cache.

A link with `?install=1` opens the install panel and removes that flag. If the browser offers no prompt, the panel displays device instructions. Test installation on your target devices. Removing a component does not uninstall an app or unregister its worker.

Optionally set `sdkVersion` to pin the expected package version in `game.json`. Keep the manifest ID, save namespace and worker scope stable across upgrades.
