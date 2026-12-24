# Runtime integration

Importing the SDK has no side effects. Construct the game once, call `init()` after the DOM is ready and call `destroy()` before mounting another game. Repeated calls are safe. Server rendering can construct the game without a DOM. Use one owner per document because viewport variables and menu listeners are document-wide.

## Configuration

Only `id` and `name` are required by `createGame`.

| Option         | Behavior                                                                                                                                       |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`           | Stable storage namespace of letters, numbers, underscores or dashes. Use lowercase letters, digits and dashes for compatibility with the CLI.  |
| `name`         | Display name of up to 100 characters. Names appear as text in the dialogs.                                                                     |
| `viewport`     | Defaults to true. Set false if the game manages its own viewport.                                                                              |
| `storage`      | Optional synchronous backend implementing `getItem`, `setItem` and `removeItem`. Defaults to localStorage.                                     |
| `i18n`         | Optional [language settings](localization.md) for dictionaries, locale detection, fallback and remembering a choice.                           |
| `install`      | Requires a same-origin `icon` path. Supply `worker` only to register an existing worker. Accepts `accent` and `panel` hex colors.              |
| `feedback`     | Requires `icon` and `submit`. Optional style fields are `accent`, `panel`, `ink`, `edge` in pixels, `font`, `headingFont` and `headingWeight`. |
| `analytics`    | A callback receiving `{ event, id, properties }` after opt-in. Omit to disable metrics.                                                        |
| `reportErrors` | Sends only the category of unhandled errors through opted-in analytics. Off by default.                                                        |
| `supportUrl`   | Optional trusted HTTP(S) address. The SDK adds `from=<id>`.                                                                                    |
| `catalogUrl`   | Optional trusted HTTP(S) address for the game collection or home page.                                                                         |

Use `game.support.href` and `game.catalog.href` to render links in your own UI. Their `open()` methods open new tabs on user interaction. Omitted destinations have an undefined `href` and do nothing. For invite links, `gameLink(base, { room: code })` preserves existing query fields. Use public room identifiers only.

## Viewport, storage and audio

- `mountViewport()` writes `--game-height` and `--game-top`. Try `height: var(--game-height, 100dvh)` on the play area. The helper tracks browser resizing, virtual keyboards and orientation while leaving pinch zoom alone. Its cleanup function restores prior values.
- `game.storage.save(slot, data, version)` returns a boolean. Save JSON-compatible values. The default version is 1. `load(slot, fallback, version, migrate)` returns the fallback for missing, corrupt or newer entries. A migration runs in memory on older entries. Validate and save the result explicitly. `remove(slot)` clears one slot. Changing `id` changes every key.
- `guestId(game.storage)` creates a random local nickname on demand. Anyone with access to local storage can replace it. Never use it for authorization.
- Call `await game.audio.unlock()` from a user gesture, `setVolume(0..1)` to set volume and `play(buffer)` with your own decoded AudioBuffer. `destroy()` closes the SDK audio context.

## Player feedback

Use `game.feedback.open('pause', true)` for a game with a running clock. The declarative equivalent is `<button data-player-feedback="pause" data-clock="true">Feedback</button>`. Choose a fixed context of 1–60 ASCII letters, digits, spaces or dashes. Avoid player names, room codes and free text.

The dialog sends a UUID, category, message and context to your `submit` function. Only bug reports include orientation and installed state. Return 200 after acknowledgement or 429 for rate limiting. The SDK keeps failed messages in memory and reuses the UUID for unedited retries. Treat the message as untrusted text and consider deduplication on your server.

`submitTo('/api/feedback')` sends a same-origin JSON POST with credentials omitted and expects a successful response with `{"accepted":true}`. For an authenticated endpoint, supply a custom `submit` callback that implements your game's session and CSRF rules. A report is sent only when the player submits the form, independently of analytics consent.

### Optional survey adapter

A server can deliver reports to a two-question PostHog survey. The following factory takes survey metadata and ingestion configuration supplied by the host.

```ts
import { createSurvey, type Ingest, type Survey } from '@rutmus/web-games-sdk/posthog'

export function feedbackRoute(survey: Survey, origins: string[], ingest: Ingest) {
  const feedback = createSurvey(survey, origins)
  return (request: Request) => feedback.receive(request, ingest)
}
```

Supply `id`, `name`, `iteration` (a number or null), `site`, `project`, `game` and two distinct `{ id, question }` entries in `questions`, category first and message second. Pass exact HTTPS origins in the allowlist. The receiver checks same-origin JSON, a 16 KiB body ceiling and a 2,000-character message limit. Enforce rate limits and other abuse controls in the host.

The `Ingest` object contains an HTTPS `host` origin and your project's public ingestion `token`. Never pass a personal API key. For static sites, pass `report => feedback.deliver(report, ingest)` to the UI if direct browser delivery is acceptable. Any browser configuration is readable by players.

## Analytics

```ts
import { createGame } from '@rutmus/web-games-sdk'

const game = createGame({
  id: 'orbit',
  name: 'Orbit',
  analytics: ({ event }) => {
    console.log('Local demo event', event)
  },
})
game.init()

// Run only after the player chooses to opt in.
game.analytics.consent(true)
await game.analytics.track('match_completed', { mode: 'solo' })
game.analytics.consent(false)
```

The core keeps consent and a random ID in memory. Opting out clears the ID. Global Privacy Control and Do Not Track suppress tracking. The sink receives only the supplied event name, ID and properties. Keep identifiers, raw URLs, chat, credentials and save data out of event names and properties.

To use PostHog, pass `posthog({ host, token })` from `@rutmus/web-games-sdk/posthog` as the sink. Other providers can use the same callback interface. [Discovery measurement](search.md) has a separate opt-in and storage lifetime. Use only the features you intend to enable.
