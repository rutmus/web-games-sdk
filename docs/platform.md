# Using the SDK across several games

## Separate play counts from detailed analytics

Importing a module sends nothing. To count game starts, configure your own endpoint, allow the production origin and provide a privacy button with `data-open-privacy`. Style the native dialog with `#game-privacy` or set `dialogId: false` to use your own controls.

```ts
import { mountPrivacy } from '@rutmus/web-games-sdk/privacy'
import { mountDiscovery } from '@rutmus/web-games-sdk/discovery'

const privacy = mountPrivacy({
  id: 'orbit',
  origins: ['https://orbit.example'],
  countUrl: 'https://orbit.example/count',
})

const disconnect = privacy.connectDiscovery((allowed) =>
  mountDiscovery(
    { id: 'orbit', url: 'https://orbit.example/', token: publicIngestionKey },
    allowed,
  ),
)

// Dispatch once per actual start. A restart counts as another play.
window.dispatchEvent(new Event('game:start'))

// On teardown
disconnect()
privacy.destroy()
```

- Counts default to off. The count request contains only `{ game: 'orbit', action: 'game_start' }`. It carries no SDK identifier, cookies or referrer. Configure your endpoint's origin policy and log retention. Like any HTTP request, it reaches a server that can see the network address.
- Set `countsByDefault: true` only when appropriate for your game. Migrate an existing on/off preference with `countKey` and a previous dated denial with `legacyKey` (`{allow:false, until:epochMilliseconds}`). Keep the same game ID to retain the separate `game.stats.<id>.v1` opt-in. Global Privacy Control, Do Not Track and storage failures disable sharing.
- Discovery requires a separate opt-in. It sends one page view and one first play per active session. Turning counts off revokes the detailed ID. Turning them back on alone does not grant detailed consent. For your own adapter, check `allowed()` before each send and return a cleanup function.
- Use `privacy.change(boolean)`, `privacy.enabled()`, and `privacy.open()` to control the master switch. For a custom count event set `event`, or use `event: false` and call `privacy.start()` directly. Dispatching both counts twice.
- Discovery accepts `startEvent`, a fixed `project`, optional extra exact `paths` and `support: { attribute: 'data-support', destination: 'help' }`. A click on a marked element sends the fixed destination after consent. Only the canonical page path is reported.

## Game events and browser state

```ts
import { createGame } from '@rutmus/web-games-sdk'

const game = createGame({
  id: 'orbit',
  name: 'Orbit',
  analytics: (metric) => console.log(metric.event),
  lifecycle: {
    onPause: () => pauseIfPlaying(),
    onResume: () => offerResume(),
    onChange: ({ online }) => setNetworkStatus(online),
  },
})
game.init()
game.analytics.consent(playerAcceptedMetrics)
await game.events.start()
await game.events.pause()
await game.events.resume()
await game.events.end('win')
game.destroy()
```

The application supplies the callbacks and the consent decision. A configured `privacy` controller also gates the sink. Revoking the master switch clears the sink's consent. The event helper records explicit transitions, ignores duplicate transitions and accepts win, loss, draw, completed or abandoned. A false result means no metric was delivered. A transition can still change play state while analytics is disabled. Use one source of `game_started` for each provider.

Use `createGameEvents(metrics)` from `/analytics` or `mountLifecycle(options)` from `/lifecycle` independently. Read initial state with `getState()`. The controller reports visibility, freeze, page history and connectivity changes and deduplicates overlapping pause reasons. The game owns timers, manual pause, audio and multiplayer reconnection. Call `destroy()` on teardown.

## Build and verify

```sh
npx web-games-sdk build game.json public
npx web-games-sdk game.json public --check
npx web-games-sdk audit ./orbit ./forest --json --strict
```

The original command without `build` still works. See the [static build guide](static.md) for required settings and output ownership. Additional options are independent.

- Set `installHash: true` to consume `#install` alongside `?install=1` on routes where this fragment is reserved for installation.
- `privacy` uses the options above. With `measurement`, both use the same game ID. Set `measurement.id` to retain an existing identifier. `lifecycle: true` exposes `window.gameLifecycle` and emits `game:lifecycle` with `{paused, online}` on changes. Static builds with SEO insert ordered scripts in the managed head. With SEO disabled, load the generated scripts yourself.
- Optional `navigation` takes `catalog`, `support` and `source`. Static builds update anchors marked like `<a data-sdk-catalog href="">Games</a>` or `<a data-sdk-support href="">Support</a>`. Existing unmarked links stay unchanged.
- Set `render: "framework"` with SEO settings to generate `game-page.json` containing metadata, guide, JSON-LD, profile content and optional links. Render those fields in your framework. Load enabled scripts with `defer` in order, privacy first, then lifecycle and discovery. The generated controller is available as `window.gamePrivacy`. Keep private keys out of build inputs.
- For a custom bundler, `buildGame(config, html?)` from `/build` returns `{ files, install, scripts, links }` without reading or writing disk. The CLI adds browser bundles, feedback assets and the receipt.

## Reading an audit

Supply one directory per game with `game.json` or `game-sdk.json`. The command inspects common source locations, package pins, and receipts in public, dist or the game root. It never runs project scripts. The grid uses `wired` for detected calls or script references, `config` for settings without detected wiring, `custom` for recognized local integrations and `-` for no match. A static scan can miss aliases and dynamic loaders or count unused code. Verify gameplay, consent and deployment separately.

Use `--json` for a report and `--strict` to fail CI on findings. Keep the build's `--check` step for exact output comparisons.

## Optional return-visit measurement

For a branded invitation at a natural break, set the following fields inside your game's existing `measurement` config and keep its privacy gate. The CLI copies the distribution and license from your app's pinned `posthog-js` dependency when `posthogJs` is enabled. Framework integrations should serve that same slim, no-external ESM build at `/game-posthog-client.js`. The browser imports it only after permission. The SDK keeps its existing per-game ID and expiry and gives PostHog memory-only storage. Only a canonical page view, first start and an optional marked support click are allowed. Replay, profiling and automatic collection are disabled.

```json
{
  "invitation": { "brand": "Studio", "name": "Orbit", "accent": "#ffd65c", "after": 3 },
  "posthogJs": true
}
```

Call `window.dispatchEvent(new Event('game:intermission'))` when the player reaches the results screen or returns home, never during play. A start or `game:resume` hides the invitation. The threshold counts starts in memory. To include existing local progress, pass a CustomEvent with `detail: { rounds: completedRounds }`. The number stays on the device. No history is replayed at acceptance. Declining leaves the separate play counter unchanged. The existing privacy UI lets the player change the decision later. Respect earlier choices, including pre-existing denials known only to your app. Restrict measurement to eligible audiences, document the processing and keep recording consent separate.

## Bring your own measurement provider

The SDK does not install any analytics vendor. Use the optional counter callback and a branded invitation independently. An endpoint may select a regional default. It should return JSON with a single `level` of `off`, `basic` or `standard` over HTTPS, without caching or setting cookies. A timeout, a missing country or an invalid response does not enable tracking. A saved opt-out, DNT or GPC takes precedence. Use `regionalPolicy` from the analytics entry point on a trusted edge with your own reviewed country list. It never enables persistent IDs or replay.

```ts
import { mountPrivacy } from '@rutmus/web-games-sdk/privacy'
import { mountMeasurement } from '@rutmus/web-games-sdk/discovery'
import type { AnalyticsProvider, CounterProvider } from '@rutmus/web-games-sdk/analytics'

export function measure(provider: AnalyticsProvider, counter: CounterProvider) {
  const id = 'orbit'
  const origin = 'https://play.example'
  const privacy = mountPrivacy(
    { id, origins: [origin], policyUrl: origin + '/policy', outcomes: true, simple: true },
    undefined,
    counter,
  )
  privacy.connectDiscovery((allowed) =>
    mountMeasurement(
      {
        id,
        url: origin + '/',
        providerName: 'Example Metrics',
        rounds: true,
        invitation: { brand: 'Example Games', name: 'Orbit' },
      },
      provider,
      allowed,
    ),
  )
  return () => privacy.destroy()
}
```

Basic receives game and action only. Standard has no visitor identity. Advanced receives the browser and visit identifiers after opt-in. A provider receives the session scope and returns a capture function and optional dispose method. Observe the abort signal, check active after async work, and discard queued calls on withdrawal. Emit one game:start per run and game:intermission at a safe break with an optional result of win, loss, draw, abandoned or completed. Resume dismisses the invitation. No previous actions are backfilled.

The PostHog adapter is available as `postHogBrowser` from the posthog entry point or via `measurement.posthogJs` for the CLI. Install and pin posthog-js in the game. Set top-level `posthogJs` to ship only the browser assets for a framework integration. Enable standard only with a reviewed policy and server hashing configured. The standard adapter uses the official cookieless mode and enforces withdrawal before capture. It never runs in response to a refusal. Recording is off by default. An analytics-only authorization never grants recording permission.

### Optional gameplay replay

To offer an explicit combined choice, set both `privacy.replayNotice` and `measurement.invitation.replayNotice` to the same public HTTPS policy URL. Set `privacy.providerName` for a different provider. Host-specific labels and policies must describe the actual collection. Both prompts disclose recording before the choice. Earlier grants keep analytics only. A legacy user may turn the setting off and back on after reading the new disclosure. A different notice URL requires a new choice. Consent lasts up to 180 days. Keep separate controls where required.

The CLI ships an additional first-party PostHog bundle for this option. It loads only after a recording grant on a page without a query string or fragment. Enable replay for the project and restrict it to the `game_replay_consent` event. The adapter uses the native session ID, masks text and input, blocks dialogs and forms, and skips canvas pixels except explicitly marked `canvas[data-replay-board]` elements. Only mark boards free of personal data. Exclude private views and attributes in your app. Pass a loader that selects the full build for `true` if overriding the built-in loader. Other providers can check `scope.replay === true` and use `createReplayControl`. Stop on abort, expiry or withdrawal.

## Home screen invitation

Add `home: {policyUrl: 'https://example.org/privacy'}` to the existing invitation. Use `home.progressKey` if migrating an earlier counter and pending flag. Keep dispatching the normal start and intermission events. The configured number of starts (three by default) is session scoped. An intermission after those starts leaves a pending flag for the next home visit, including a new tab or session.

Put `data-game-home` on a single idle home element only. Remove it for active games, overlays, lobbies, loading, and results. Optionally give it the active language as its value. After 1.1 seconds of visible home without another dialog, the SDK opens a modal. Style `dialog[data-game-invitation]`, `.privacy-emblem`, and the two equally prominent buttons under `.privacy-actions`. A hidden `[data-invitation-art]` element inside the home marker can supply decorative children. The heading and descriptions are linked for assistive technology. Escape declines. A decision is for analytics only. Recording always requires a separate explicit disclosure.

For design review open the home page with the exact fragment `#privacy-preview`. Neither button records a decision in that view. It does not override the host measurement gate. Hosts using their own consent store can instead call `mountHomeInvitation` from the discovery module, supplying the same lifecycle, a game-specific progress key, and callbacks for undecided, ready and choose. Dispose on unmount.
