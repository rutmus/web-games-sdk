# Back navigation

Mount one controller on a game page. Describe the open screens in order, starting just above Home. Each function dismisses one screen. Back calls the last function. At Home the stack is empty and the browser can leave normally. The controller stores only a visit ID and depth in history, keeping the current URL and unrelated state. Moves, timer updates and re-renders do not create entries.

## React

```tsx
import { useGameBack } from '@rutmus/web-games-sdk/react'

function Game() {
  const steps = []
  if (playing) steps.push(online ? confirmLeave : saveAndReturnHome)
  if (paused) steps.push(resume)
  if (showingCustomMenu) steps.push(closeMenu)
  useGameBack(steps)
  // Render the current screen.
}
```

A confirmation may open another panel. Perform irreversible actions only after an explicit choice. Make the screen's own buttons and shortcuts update the same state. A native dialog is counted automatically, so omit it from the steps.

## JavaScript

```js
import { mountBackNavigation } from '@rutmus/web-games-sdk/navigation'

const nav = mountBackNavigation({
  steps: () => (playing ? [pause] : []),
})
// Call after each screen change, including in-game Close and Home.
nav.sync()
// On teardown
nav.destroy()
```

For a static game, set `"backNavigation": true` in the build config. The CLI copies the standalone module to `game-navigation.mjs`. Import the function from that file and mount it once.

## Dialogs and routing

The controller follows native modal dialogs, including SDK language, privacy, feedback and install panels. It honors cancel handlers. Native dismissal and explicit Close consume the corresponding entry. The SDK match record panel registers its replay while open. To integrate another overlay, call `registerBackLayer(close)` after mounting and call the returned cleanup on dismissal. Layers sit above screen steps in opening order. A custom overlay can also be a step if it never opens above native panels.

Pass `dialogs: false` or a predicate such as `dialogs: panel => !panel.hasAttribute('data-own-navigation')` when an existing router owns specific dialogs. Do not attach two Back handlers to the same screen. Keep route changes in the host router. If the host listens for popstate, use `isGameBackState(event.state)` to recognize in-page entries before refetching content for the same route. Preserve history.state when normalizing the URL.

The controller consumes stale Forward entries instead of replaying game actions. On reload, restore gameplay from the game's own save. Browsers may skip scripted entries before the first user interaction. Test hardware Back in installed mode as well as toolbar Back, keyboard dismissal, mixed Close and Back, rapid input and online leave cancellation.
