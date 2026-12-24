# Hello, World!

[Play now](https://rutmus.github.io/web-games-sdk/hello-world/) · [All examples](https://rutmus.github.io/web-games-sdk/)

One button, one timer and one local record. Start a round, wait for the planet to say **Hello!**, then tap it. Try to beat your fastest reaction time. You can also focus the button and use Space or Enter.

Run these commands from the repository root with Node.js 22.13+.

```sh
npm ci
npm run hello
```

Open [the game](http://127.0.0.1:4318). The complete example lives in [index.html](index.html). Skip to the final `<script>` to see the game logic. There is no backend, account, telemetry or remote artwork.

## Where the SDK fits

**Start the game.** Load the browser bundle after the markup. Choose a stable ID for each game so saves stay separate.

```html
<script src="../../dist/index.global.js"></script>
<script>
  const game = WebGamesSDK.createGame({ id: 'hello-world', name: 'Hello, World!' })
  game.init()
</script>
```

**Fit the screen.** The SDK updates `--game-height` as the visible viewport changes.

```css
body {
  min-height: var(--game-height, 100dvh);
}
```

**Remember the fastest round.** The game measures elapsed time with `performance.now()`. The SDK stores one number under `hello-world:best-ms`. A missing record starts at `Infinity` so the first successful round wins.

```js
let best = game.storage.load('best-ms', Infinity)

function finishRound(ms) {
  if (ms < best) {
    best = ms
    game.storage.save('best-ms', best)
  }
}
```

The example also checks that a restored score is a valid number. If storage is blocked, the player can still beat the in-memory record until the page reloads.

**Leave and return.** The game cancels its own timeout on `pagehide` and calls `game.destroy()` to release the SDK listeners. When the browser restores the page from its back/forward cache, `game.init()` reconnects the SDK.

## Try a change

Add a reset button beside the record. In its click handler, call `game.storage.remove('best-ms')`, set `best = Infinity` and call `reset()`. Reload the page to check that the old record is gone.

The [example tests](../../tests/hello-world.test.mjs) play the actual HTML with a controlled clock. Run `npm test` to exercise the game or `npm run coverage` for a report on the SDK modules. For install and feedback controls, see [plain JavaScript](../vanilla/game.js) and [React](../react/main.tsx).
