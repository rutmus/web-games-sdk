# Web Games SDK

Add local saves, an install button, player feedback and multiplayer rooms to a browser game. Keep your own renderer, game loop, backend and visual design.

**TypeScript · ESM · Plain HTML · Optional React 18+ · MIT**

The core has zero runtime dependencies. A minimal game makes no SDK network requests and writes nothing to storage on startup. You supply the game ID, artwork, destinations and any optional services. No SDK account is required.

## Play Hello, World!

Build a one-button reaction game with the SDK. Wait for the planet to say **Hello!**, tap it and see if you can beat your best time. The [implementation walkthrough](https://github.com/rutmus/web-games-sdk/tree/main/examples/hello-world) explains how a single HTML file handles initialization, screen sizing, local saves and cleanup.

Use Node.js 22.13+ and npm.

```sh
git clone https://github.com/rutmus/web-games-sdk.git
cd web-games-sdk
npm ci
npm run hello
```

Open [the local game](http://127.0.0.1:4318) and read the [source](https://github.com/rutmus/web-games-sdk/blob/main/examples/hello-world/index.html). Stop the server before switching examples.

| Command                   | Example             | What to try                                                          |
| ------------------------- | ------------------- | -------------------------------------------------------------------- |
| `npm run hello`           | Hello, World!       | Tap early, then finish a round and reload to check the saved record. |
| `npm run demo`            | Starlight, plain JS | Try the standalone install and feedback controls.                    |
| `npm run demo -- --react` | Starlight, React    | Collect stars and reload to see local saves through `useGame()`.     |

The Starlight demos discard feedback.

## Install from source

To try the current source before a registry release, run `npm pack` in the installed SDK checkout. From your game's directory, install the archive that npm printed. For example, with sibling checkouts and version 0.4.0, run

```sh
npm install --save-exact ../web-games-sdk/rutmus-web-games-sdk-0.4.0.tgz
```

The package includes TypeScript declarations, browser bundles and the `web-games-sdk` CLI. React is an optional peer dependency.

## Start with a save slot

```ts
import { createGame } from '@rutmus/web-games-sdk'

const game = createGame({ id: 'orbit', name: 'Orbit' })
game.init()

function finishRound(points: number) {
  const best = game.storage.load<number>('best', 0)
  return game.storage.save('best', Math.max(best, points))
}

// Call game.destroy() when your game unmounts.
```

Choose a stable, distinct `id` for each title. This example writes `orbit:best` only when `finishRound` runs. By default, the SDK also keeps the CSS variables `--game-height` and `--game-top` in sync with the visible viewport.

## Add the features you need

```ts
import { createGame, submitTo, type GameConfig } from '@rutmus/web-games-sdk'

const config: GameConfig = {
  id: 'orbit',
  name: 'Orbit',
  install: { icon: '/icon-192.png', worker: '/game-sw.js' },
  feedback: {
    icon: '/icon-192.png',
    accent: '#ffdc68',
    submit: submitTo('/api/feedback'),
  },
  supportUrl: 'https://studio.example/support',
  catalogUrl: 'https://studio.example/games',
}

const game = createGame(config)
game.init()
```

Supply the icon, generate the worker and manifest, and implement your feedback endpoint before enabling those controls. The [integration guide](docs/integration.md) covers each option. You can use the game methods directly or add buttons to your own menu.

```html
<button type="button" data-install-game>Install</button>
<button type="button" data-player-feedback="pause">Feedback</button>
```

### React

Pass a stable configuration object to the provider. It owns setup and cleanup, so omit the manual `init()` call.

```tsx
import { GameProvider, InstallButton, FeedbackButton } from '@rutmus/web-games-sdk/react'

const config = {
  id: 'orbit',
  name: 'Orbit',
  install: { icon: '/icon-192.png' },
  feedback: { icon: '/icon-192.png', submit: () => 200 }, // Local demo only
}

export function Menu() {
  return (
    <GameProvider config={config}>
      <InstallButton />
      <FeedbackButton context="menu" />
    </GameProvider>
  )
}
```

### Plain HTML

Copy `dist/index.global.js` from the built package into your public folder. Load it once at the end of the body.

```html
<script src="/index.global.js"></script>
<script>
  const game = WebGamesSDK.createGame({ id: 'orbit', name: 'Orbit' })
  game.init()
</script>
```

For standalone install, viewport and feedback scripts, see the [static build guide](docs/static.md).

## Modules

| Import from `@rutmus/web-games-sdk` | What it does                                                                                                  |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Package root                        | Lifecycle, storage, audio playback, viewport, install and feedback UI, links, consent, errors and room client |
| `/react`                            | Provider, `useGame()` and menu buttons                                                                        |
| `/pwa`                              | Manifest and network-first launch worker                                                                      |
| `/server`                           | Fetch room handler, in-memory store, D1 adapter and SQL schema                                                |
| `/posthog`                          | Optional metric sink and two-question survey delivery                                                         |
| `/seo`                              | Canonical URLs, social tags, structured data, sitemap and robots rules                                        |
| `/geo`                              | Game summary, publisher, guide links and player questions                                                     |
| `/discovery`                        | Referral classification and optional consent-based visit and start measurement                                |

## Guides and examples

- [Runtime configuration, saves and privacy](docs/integration.md)
- [Static builds and PWA installation](docs/static.md)
- [Multiplayer authentication and request flow](docs/rooms.md)
- [Search, FAQs and referral measurement](docs/search.md)
- [Vanilla JS](https://github.com/rutmus/web-games-sdk/tree/main/examples/vanilla), [React](https://github.com/rutmus/web-games-sdk/tree/main/examples/react) and [server](https://github.com/rutmus/web-games-sdk/blob/main/examples/server/worker.mjs) examples

Run `npm run coverage` for line, branch and function coverage of the compiled SDK modules. `npm run check` also verifies the examples and installs the packed result in a clean consumer. See [Contributing](CONTRIBUTING.md), [Security](SECURITY.md), the [changelog](CHANGELOG.md) and the [MIT license](LICENSE).
