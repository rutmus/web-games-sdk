# Web Games SDK

[![npm version](https://img.shields.io/npm/v/@rutmus/web-games-sdk)](https://www.npmjs.com/package/@rutmus/web-games-sdk)

Add [tiered achievements](docs/achievements.md), language switching, local saves, an install button, player feedback and multiplayer rooms to a browser game.

**Designed for [ChatGPT Sites](https://help.openai.com/en/articles/20001339-creating-and-using-chatgpt-sites) and the Cloudflare stack** ([Workers](https://developers.cloudflare.com/workers/runtime-apis/handlers/fetch/) and [D1](https://developers.cloudflare.com/d1/worker-api/)). You can also serve games from static HTTPS hosting. For multiplayer on another stack, connect a Fetch-compatible route and a database through the [room store interface](docs/rooms.md).

**TypeScript · ESM · Plain HTML · Optional React 18+ · MIT**

The core has zero runtime dependencies. A minimal game makes no SDK network requests and writes nothing to storage on startup. You supply the game ID, artwork, destinations and any optional services. No SDK account is required.

## Install

```sh
npm install @rutmus/web-games-sdk
```

The [npm package](https://www.npmjs.com/package/@rutmus/web-games-sdk) includes TypeScript declarations, browser bundles and the `web-games-sdk` CLI. React is optional. [Start with a save slot](#start-with-a-save-slot) or [add a language switcher](#share-translations-across-games).

For new projects, use the scoped name above. If you prefer shorter imports such as `web-games-sdk/server`, run `npm install web-games-sdk` instead. The official [short package](https://www.npmjs.com/package/web-games-sdk) installs the exact matching version of `@rutmus/web-games-sdk`.

## [Play the examples](https://rutmus.github.io/web-games-sdk/)

Open a demo in your browser. No clone, build or account required.

| Live demo                                                                 | What to try                                                                   | Implementation                                                                                          |
| ------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| [Hello, World!](https://rutmus.github.io/web-games-sdk/hello-world/)      | Wait for the planet to say **Hello!**, tap it and try to beat your best time. | [One HTML file and walkthrough](https://github.com/rutmus/web-games-sdk/tree/main/examples/hello-world) |
| [Starlight · JavaScript](https://rutmus.github.io/web-games-sdk/vanilla/) | Collect stars and try the install and feedback buttons.                       | [Vanilla JS](https://github.com/rutmus/web-games-sdk/tree/main/examples/vanilla)                        |
| [Starlight · React](https://rutmus.github.io/web-games-sdk/react/)        | Try a custom language button and all twelve flags. Collect stars and reload.  | [React](https://github.com/rutmus/web-games-sdk/tree/main/examples/react)                               |
| [Room counter](https://rutmus.github.io/web-games-sdk/server/)            | Add a point, try as a spectator, then replay your last move.                  | [Room handler](https://github.com/rutmus/web-games-sdk/tree/main/examples/server)                       |

Both Starlight demos discard feedback. The room demo simulates a player and a spectator in one tab. Only the player can score, and replaying a move with an old version leaves the score unchanged. [Follow the three moves](docs/rooms.md#try-the-room-counter) to see how a real server would check them.

### Run locally

Use Node.js 22.13+ and npm.

```sh
git clone https://github.com/rutmus/web-games-sdk.git
cd web-games-sdk
npm ci
npm run hello
```

Open [Hello, World! locally](http://127.0.0.1:4318). Stop the server and run `npm run demo` for JavaScript or `npm run demo -- --react` for React. To serve all four examples together, follow the [gallery instructions](CONTRIBUTING.md#example-gallery).

To test a local change in another game, run `npm pack` in the SDK checkout. From the game's directory, run `npm install /path/to/archive.tgz` using the path to the file npm printed.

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

## Share translations across games

[Try the language switcher](https://rutmus.github.io/web-games-sdk/react/). English is built in. Import Arabic, French, German, Hebrew, Italian, Japanese, Korean, Portuguese, Russian, Simplified Chinese or Spanish as needed. Each game can override shared labels, supply its own text and add more languages.

```ts
import { createGame } from '@rutmus/web-games-sdk'
import { he, es } from '@rutmus/web-games-sdk/locales'

const game = createGame({
  id: 'orbit',
  name: 'Orbit',
  i18n: {
    locale: 'auto',
    persist: true,
    messages: {
      en: { launch: 'Launch the rocket' },
      he: { ...he, launch: 'שיגור הטיל' },
      es: { ...es, launch: 'Lanzar el cohete' },
    },
  },
})
game.init()

const { t, setLocale } = game.i18n
// Example of the values after a player switches to Hebrew
setLocale('he')
t('score') // ניקוד
t('launch') // שיגור הטיל
```

Keep your own menu design with a [game-themed language popup](docs/localization.md#a-language-popup-with-your-own-button). Bind a button with `mountLanguagePopup(game.i18n)`, call `useLanguagePopup()` in React or mark a button with `data-game-language-trigger` on a page using the language adapter. All twelve SVG flags are available separately. The game owns the artwork, button placement and CSS.

React games can drop `<LanguageSelect />` inside `<GameProvider>` and use `useI18n()`. See the [localization guide](docs/localization.md) for plain HTML, plurals, fallback languages and right-to-left layout.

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
| `/achievements`                     | Optional progress rules, tier unlocks, a local save slot and a customizable gallery                           |
| `/languages`                        | Native select or themed popup, automatic detection, saved choices and dynamic control labels                  |
| `/flags`                            | Native names, local SVG data URLs and individual assets such as `/flags/he.svg`                               |
| `/locales`                          | Shared vocabulary and SDK dialog text in twelve languages                                                     |
| [`/power`](docs/power.md)           | Battery saver, paint limits, visible polling and background audio suspension                                  |
| [`/navigation`](docs/navigation.md) | Browser Back, native dialogs, overlays and game screens in JavaScript or React                                |
| `/react`                            | Provider, `useGame()`, `useAchievements()`, `useI18n()`, language picker and menu buttons                     |
| `/pwa`                              | Manifest and network-first launch worker                                                                      |
| `/server`                           | Fetch room handler, in-memory store, D1 adapter and SQL schema                                                |
| `/posthog`                          | Optional metric sink and two-question survey delivery                                                         |
| `/seo`                              | Canonical URLs, social tags, structured data, sitemap and robots rules                                        |
| `/geo`                              | Game summary, publisher, guide links and player questions                                                     |
| `/discovery`                        | Referral classification and optional consent-based visit and start measurement                                |

## Guides and examples

- [Settings menus, audio and existing save formats](docs/player.md)
- [Runtime configuration, saves and privacy](docs/integration.md)
- [Languages, vocabulary and per-game translations](docs/localization.md)
- [Privacy controls, analytics, lifecycle, builds and multi-game audits](docs/platform.md)
- [Static builds and PWA installation](docs/static.md)
- [Multiplayer authentication and request flow](docs/rooms.md)
- [Search, FAQs and referral measurement](docs/search.md)

Run `npm run coverage` for line, branch and function coverage of the compiled SDK modules. `npm run check` also verifies the examples and installs the packed result in a clean consumer. See [Contributing](CONTRIBUTING.md), [Security](SECURITY.md), the [changelog](CHANGELOG.md) and the [MIT license](LICENSE).
