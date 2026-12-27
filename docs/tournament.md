# Single-elimination tournaments

Use a power of two distinct, nonempty string IDs. Pass a fresh unsigned 32-bit seed at the start. Pair adjacent entries from left to right. Each new snapshot retains all completed rows, ending with a single champion. A round must supply exactly one winner per pair in order. The game owns simulation, ties, retries and rewards.

```ts
import {
  drawBracket,
  advanceBracket,
  isBracket,
  tournamentRandom,
} from '@rutmus/web-games-sdk/tournament'
import { createSaveSlot } from '@rutmus/web-games-sdk/saves'
import type { Bracket } from '@rutmus/web-games-sdk/tournament'

const ids = ['wind', 'earth', 'water', 'fire']
const slot = createSaveSlot<Bracket>({
  key: 'orbit:cup',
  version: 1,
  valid: (value): value is Bracket => isBracket(value, ids),
})
const save = slot.read()
if (save.status === 'missing') {
  const cup = drawBracket(ids, crypto.getRandomValues(new Uint32Array(1))[0]!)
  const draw = cup.rows[0]!
  const coin = tournamentRandom(cup.seed, 1)
  const next = advanceBracket(cup, 0, [draw[0]!, draw[coin() < 0.5 ? 2 : 3]!])
  if (!save.commit(next)) throw Error('Reload before trying again')
}
```

Pass the original ordered IDs to verify the draw on recovery. Keep the current game and progress in the same save transaction for mid-match recovery. Use one stream number per simulation or decision and save any counter. Stream zero drives the draw. This generator is deterministic and unsuitable for secrets or competitive randomization.

## Optional measurement

For games already using discovery, supply a finite vocabulary under `measurement.milestones` in the manifest. For example, set `{"names":["cup_started"],"fields":{"game_stage":["first","last"]}}`. Dispatch `window.dispatchEvent(new CustomEvent('game:milestone',{detail:{name:'cup_started',game_stage:'first'}}))`. Only configured names and exact string values pass. Keys must start with `game_`. Use non-personal categories only. Standard daily measurement, disabled analytics and browser privacy signals suppress these events. The default configuration adds no events or storage.
