# Settings, saves and audio

Use the optional `/player` entry, or import `/saves`, `/settings` and `/audio` individually. Importing these modules has no side effects.

## Keep an existing save format

```ts
import {
  createSaveAdapter,
  createToggle,
  mountSettings,
  createAudioBus,
} from '@rutmus/web-games-sdk/player'

const store = createSaveAdapter('arcade.')
const best = Number(store.readText('high', '0'))
const sound = createToggle(store, 'muted', { on: '0', off: '1', fallback: true })
const audio = createAudioBus({ muted: !sound.get() })
const menu = mountSettings({
  title: 'Settings',
  items: [
    {
      label: 'Sound',
      get: sound.get,
      set(value) {
        if (!sound.set(value)) return false
        audio.setMuted(!value)
        if (value) void audio.unlock()
        return true
      },
    },
  ],
})
```

Call `menu.open()` from a button, `menu.refresh()` after external changes and `menu.destroy()` on teardown. Style `dialog[data-game-settings]` and its switches using `[aria-checked=true]`. Supply translated labels, including `errorLabel` and `closeLabel`. Action items accept `{ label, action }`. For a custom menu, spread `settingSwitch(label, checked)` onto a React button or call `syncSettingSwitch(button, label, checked)` after updates. The game handles clicks in both cases. For an existing native dialog, call `openSettingsPanel(dialog, { opener, lockScroll: true, focus: 'input' })` in an effect. Return its cleanup to restore the page and focus on unmount.

The example reads the literal keys `arcade.high` and `arcade.muted`. No envelope or automatic migration is added. `readText` and `readJSON` take a fallback. The latter accepts a third argument for validation. `writeText` and `writeJSON` report success as a boolean. JSON writes refuse malformed existing JSON. Toggle writes refuse unknown encodings. An app that needs schema checks should use a validated slot or keep its own transaction logic. Pass a storage backend or a lazy getter such as `() => window.sessionStorage` as the adapter’s second argument. The low-level `getItem`, `setItem` and `removeItem` methods propagate storage errors, allowing the game to handle quota failures, conflicts and multi-key restores.

## Migrate only after validation

```ts
import { createSaveSlot } from '@rutmus/web-games-sdk/saves'

const slot = createSaveSlot({
  key: 'orbit.progress.v2',
  legacyKey: 'orbit.stage',
  version: 2,
  valid: (v): v is { stage: number } =>
    typeof v === 'object' &&
    v !== null &&
    'stage' in v &&
    Number.isSafeInteger(v.stage) &&
    Number(v.stage) >= 0,
  migrate: (old, from) => {
    if (from === 0 && typeof old === 'number') return { stage: old }
    throw Error('Unrecognized version')
  },
})
const snapshot = slot.read()
if (snapshot.status === 'migrated') {
  const saved = snapshot.commit(snapshot.data)
  if (!saved) console.warn('Save changed or storage unavailable')
}
```

A slot uses JSON `{ version, data }` at the exact key. Raw JSON at a separate legacy key is version zero. Reading never rewrites or removes the source. A missing, ready or migrated snapshot offers a one-shot commit. Read again after a successful commit. Invalid, unavailable and future records have no commit. An optimistic recheck detects intervening changes before a write. It cannot make browser storage atomic across tabs. Continue using game-specific coordination for concurrent saves.

## Audio lifecycle

Call `audio.unlock()` in a user gesture. Route sounds through `audio.output()` for shared mute and volume, or use `audio.acquire()` to obtain a lazy, reusable context for an existing mixer. Direct connections to the context destination bypass the SDK gain. Call `audio.destroy()` when the owner unmounts. Games keep their own sounds, scheduling and autoplay decisions. The optional `context` factory must return a context owned by this bus.

## Static builds

Set `"player": "module"` in the CLI configuration and import from `./game-player.mjs`. For classic scripts choose `"player": "global"`, load `game-player.js` before the game and use `GamePlayer`. Both files are tracked in the build receipt. Run `web-games-sdk audit . --strict` to check wiring, then test a real old-format fixture before deploying.

## Existing journals and mixers

For custom save journals, `readSaveJSON(storage, key)` returns decoded data or null on a missing or unreadable value. Validate it before use. `writeSaveJSON(storage, key, value)` serializes and writes directly, propagating errors to your rollback handler. Use it only when the game already validates the destination and handles conflicts. For an existing audio graph, call `acquireAudioContext(current, host)` during a user gesture. It reuses an open context and throws if creation is unavailable. Your mixer retains responsibility for resuming and closing it.
