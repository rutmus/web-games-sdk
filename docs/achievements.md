# Tiered achievements

Define what counts in the game. Let the SDK record progress, award each tier once and remember a player's chosen goal. The module runs locally and needs no account.

## Start a run

```js
import { createAchievements } from '@rutmus/web-games-sdk/achievements'

const medals = createAchievements({
  gameId: 'orbit',
  definitions: [
    { id: 'chain', metric: 'combo', rule: 'max', tiers: [2, 5, 10] },
    { id: 'distance', metric: 'meters', rule: 'cumulative', tiers: [100, 500, 1000] },
    { id: 'rescue', metric: 'saved', rule: 'count', tiers: [1, 10, 25] },
  ],
  defaultPin: 'chain',
})

const off = medals.onUnlock(({ id, tier, target }) => console.log(id, tier, target))
const run = medals.startRun()
run.reportMany([
  ['combo', 5],
  ['meters', 60],
  ['saved', true, 'rescue-1'],
])
run.report('meters', 80)
console.log(run.finish())
off()
```

One action can cross multiple targets. The example awards two combo tiers and one rescue tier, and adds 80 meters to lifetime distance. Each batch validates its samples before applying them and makes at most one save. Report gameplay events when they happen, outside the render loop.

## Choose a rule

| Rule         | What to send                                            | What advances                                                        |
| ------------ | ------------------------------------------------------- | -------------------------------------------------------------------- |
| `max`        | A nonnegative reading                                   | Highest reading. Report the actual combo, including a reset to zero. |
| `min`        | A nonnegative result such as a race time                | Lowest reading. Use descending targets.                              |
| `count`      | `true` or omit the value                                | One per qualifying event                                             |
| `streak`     | A boolean for every attempt                             | Consecutive successes across runs. Send false on a break.            |
| `cumulative` | The absolute running total starting at zero in each run | Sum of run peaks. Repeated readings and decreases add nothing.       |
| `unique`     | A stable string key                                     | Distinct keys across runs, capped at the last tier                   |
| `boolean`    | A boolean                                               | First success, using `tiers: [1]`                                    |

Use strictly increasing positive targets except for `min`. Keep IDs and the meaning of metrics stable across releases. Multiple goals can share a metric if they accept the same samples. A definition can supply a `rewards` array of optional reward IDs in tier order. The game decides how to apply them.

- Begin each eligible attempt with `startRun()`. A new run invalidates the previous handle. Skip practice runs. Call `finish()` for the unlocks in that run.
- For replay protection, `startRun(id)` reserves the ID immediately. Repeating one of the last 64 explicit IDs returns a handle with `accepted === false`. This is for complete attempts. A reserved ID cannot resume a run.
- To de-duplicate callbacks within a run, use `report(metric, value, eventId)` with a stable event ID per metric. IDs also work in batch tuples.
- Read `getAll()`, `getProgress(id)` or `getRecentlyUnlocked()`. An unlock has an ID, a one-based tier, the target and an optional reward. `pin(id)` selects one goal and `pin(null)` clears it. Both `subscribe(listener)` and `onUnlock(listener)` return unsubscribe functions.
- React users can pass a stable store to `useAchievements(medals)` from `@rutmus/web-games-sdk/react` for a reactive list.

## Add a gallery

For static HTML, enable `"achievements": true` in the game manifest and run `web-games-sdk build game.json dist`. Include the generated stylesheet and script before your game. With plain scripts, read `createAchievements` and `mountAchievements` from `window.GameAchievements`. ESM users can import both functions from the achievements module and serve the generated CSS.

```html
<link rel="stylesheet" href="game-achievements.css" />
<button id="medals">Medals</button>
<aside id="target"></aside>
<output id="award" hidden></output>
<button id="summary" hidden></button>
<script src="game-achievements.js"></script>
```

```js
const names = {
  chain: ['Chain reaction', 'Build a combo in one run.'],
  distance: ['Explorer', 'Travel this many meters across runs.'],
  rescue: ['Lifeline', 'Rescue this many travelers.'],
}
const ui = window.GameAchievements.mountAchievements({
  achievements: medals,
  launcher: document.querySelector('#medals'),
  tracker: document.querySelector('#target'),
  notification: document.querySelector('#award'),
  theme: 'orbit',
  describe(id, locale) {
    const [name, description] = names[id]
    return { name, description }
  },
})
```

Supply game translations in `describe(id, locale)` and optionally return an `image` URL. Use `title`, `hero` and `format(id, value, locale)` to personalize the gallery. Override `--wg-accent`, `--wg-ink`, `--wg-paper`, `--wg-edge` and `--wg-tint` on `dialog.wg-achievements[data-theme="orbit"]`. Position the tracker and notifications inside your HUD and respect the hidden attribute.

The dialog follows the document language. Shared controls and six rank names cover English, Hebrew, Arabic, Spanish, Portuguese, French, German, Italian, Russian, Japanese, Korean and Simplified Chinese. Override `locale` or `labels` for other catalogs and call `ui.refresh()` when they change. Use `ui.recap(button)` on the results screen, then show the button. Call `ui.clear()` to remove pending notices and `ui.destroy()` on teardown. Pause real-time play before calling `ui.open()` or put the launcher in menus.

## Offer collectible badges

Pass a `badges` option to `mountAchievements` for a gallery with one evolving badge per goal.

```js
const showcase = document.createElement('span')
document.querySelector('#medals').append(showcase)
const ui = mountAchievements({
  achievements: medals,
  badges: { shape: 'crystal', showcase },
  launcher: document.querySelector('#medals'),
  describe(id) {
    const [name, description] = names[id]
    return { name, description, image: 'art/' + id + '.webp' }
  },
})
```

Give the showcase element a width in your menu. Select `seal` or `crystal` for the frame. The built-in frame artwork uses SVG data URLs. A browser policy restricting images must allow these URLs for the frames to appear. Sharing a showcase is optional. Omit it to hide the wear control.

The count shows how many goals have at least one unlocked tier. Expand a card to preview the artwork and target for each tier. The last tier adds a crown. The renderer supports six distinct earned designs, reusing the penultimate design for extra intermediate targets.

`medals.feature(id)` displays the highest tier earned for that goal and follows future upgrades. The goal must already be unlocked. Pass `null` to clear the selection. `getProgress(id).featured` is independent of `pinned`. Existing records default to no featured badge. Supply `badges.labels(locale)` to override `badgeLabels(locale)`.

## Preserve saves

The store uses a versioned slot at `<gameId>:achievements`. Pass `storage` to use another SDK storage backend. Existing game records stay in their own slots. Import verified max or min records with `seedBest(id, value)` before play. Repeating this import is safe and emits no unlocks. Avoid inferring counts or streaks from old scores.

Unavailable storage or an unreadable or newer slot leaves progress in memory. Check `isPersistent()` and call `refresh()` on relevant storage events to follow another tab. Simultaneous writes across tabs can race. Treat local achievements as player feedback and validate competitive rewards independently.
