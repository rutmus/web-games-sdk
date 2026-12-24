# Web Games SDK

`web-games-sdk` is the official short name for [`@rutmus/web-games-sdk`](https://www.npmjs.com/package/@rutmus/web-games-sdk). Each release depends on the exact same version of the scoped SDK and forwards its JavaScript exports, TypeScript types and CLI.

For new games, we recommend `npm install @rutmus/web-games-sdk`. To use the shorter import path, install this package instead.

```sh
npm install web-games-sdk
```

```js
import { createGame } from 'web-games-sdk'
import { he } from 'web-games-sdk/locales'

const game = createGame({
  id: 'orbit',
  name: 'Orbit',
  i18n: { messages: { he } },
})
game.init()
game.i18n.setLocale('he')
console.log(game.i18n.t('play'))
// Call game.destroy() when the game unmounts.
```

Use the same subpaths as the scoped SDK, including `web-games-sdk/server` and `web-games-sdk/react`. React is optional. The command stays `web-games-sdk`. For standalone browser bundles, use the scoped package.

[Documentation](https://github.com/rutmus/web-games-sdk#readme) · [Play the examples](https://rutmus.github.io/web-games-sdk/) · [MIT license](https://github.com/rutmus/web-games-sdk/blob/main/LICENSE)
