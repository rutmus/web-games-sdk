# Power controls

Import from `@rutmus/web-games-sdk/power` or the generated player module. The SDK does not read battery level or send telemetry. Battery saver starts off and is saved locally for this origin. If storage is unavailable it lasts for the page.

```js
import { bindBatterySaver, createFrameGate, visiblePoll } from '@rutmus/web-games-sdk/power'

const remove = bindBatterySaver(document.querySelector('#save-power'))
const sky = createFrameGate(20, 10)
function draw(now) {
  if (sky.due(now)) paintSky(now)
}
const stop = visiblePoll(refreshLobby, 6500, showError)
```

Use a labelled checkbox. `batterySaverLabel(locale)` supplies a short label. Call `remove()` and `stop()` when leaving. Use `batterySaver()`, `setBatterySaver(value)` and `onBatterySaverChange(callback)` for custom controls.

Pass animation timestamps in milliseconds. Call `sky.reset()` after resizing, or `sky.due(now, true)` for an immediate frame. Skip repeated paints of unchanged boards entirely. Keep input, deadlines and physics independent of paint frequency.

Polling starts immediately when visible and online. The delay in milliseconds can be a function. It starts after each request finishes. A pending request may finish while hidden. Cancel or disregard stale results in the host. Keep match deadlines on the server and preserve required presence heartbeats separately.

Pass `pauseWhenHidden: true` to `createAudioBus` or use `pauseAudioWhenHidden(context)` on an exclusively owned context. Call the returned cleanup on disposal. Keep audio unlock in a user gesture. Games with their own pause and fade logic should keep ownership of that context.
