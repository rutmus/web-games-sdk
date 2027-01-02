# Languages and shared vocabulary

[Play Starlight](https://rutmus.github.io/web-games-sdk/react/) and change the language between taps. The score survives the switch. The [game dictionary](https://github.com/rutmus/web-games-sdk/blob/main/examples/react/messages.ts) adds the star button, the count and a note. The SDK supplies the rest of the controls.

## Choose languages

English (`en`) is included in the core. Import the packs you use from `@rutmus/web-games-sdk/locales`.

| Code | Language | Code | Language  |
| ---- | -------- | ---- | --------- |
| `en` | English  | `he` | עברית     |
| `ar` | العربية  | `es` | Español   |
| `de` | Deutsch  | `fr` | Français  |
| `ja` | 日本語   | `pt` | Português |
| `it` | Italiano | `ru` | Русский   |
| `ko` | 한국어   | `zh` | 简体中文  |

Each pack covers 48 game terms and 25 dialog messages. Browse the [English keys](https://github.com/rutmus/web-games-sdk/blob/main/src/i18n.ts) and [additional packs](https://github.com/rutmus/web-games-sdk/blob/main/src/locales.ts). Use `t('play')`, `t('settings')`, `t('yourTurn')` or any key you supply. Dictionaries are local data. The SDK never sends text to a translation service.

```ts
import { createGame } from '@rutmus/web-games-sdk'
import { es, he } from '@rutmus/web-games-sdk/locales'

const game = createGame({
  id: 'garden',
  name: 'Garden',
  i18n: {
    locale: 'auto',
    fallback: 'en',
    persist: true,
    messages: {
      en: {
        play: 'Plant a seed',
        harvest: { one: '{count} apple', other: '{count} apples' },
      },
      es: {
        ...es,
        play: 'Plantar una semilla',
        harvest: { one: '{count} manzana', other: '{count} manzanas' },
      },
      he: {
        ...he,
        play: 'נטיעת זרע',
        harvest: { one: 'תפוח אחד', other: '{count} תפוחים' },
      },
      'es-MX': { play: 'Sembrar una semilla' },
      it: { play: 'Pianta un seme' },
    },
  },
})
game.init()
const { i18n } = game
```

The spread includes a shared dictionary. Keys after it override that game's wording. English overrides merge with the core. Add another language with its own tag and messages, as with Italian above. No changes to the SDK are needed.

## Switch and redraw

`i18n.locales` lists the configured tags including English. Call `setLocale(tag)` from your menu. It returns false for an invalid or unavailable language and leaves the current choice intact. `subscribe` returns a function to remove your listener. Initial rendering is up to the game.

```js
// The page has a <main> with a <select>, a play <button> and an <output>.
const root = document.querySelector('main')
const picker = root.querySelector('select')
for (const tag of i18n.locales) {
  const label = new Intl.DisplayNames([tag], { type: 'language' }).of(tag)
  picker.add(new Option(label, tag))
}
function render() {
  root.lang = i18n.locale
  root.dir = i18n.dir
  picker.value = i18n.locale
  picker.setAttribute('aria-label', i18n.t('language'))
  root.querySelector('button').textContent = i18n.t('play')
  root.querySelector('output').textContent = i18n.t('harvest', { count: 3 })
}
picker.onchange = () => i18n.setLocale(picker.value)
const unsubscribe = i18n.subscribe(render)
render()

// When the game unmounts, call unsubscribe() and game.destroy().
```

For a plain HTML project, load `dist/index.global.js` and `dist/locales.global.js` in order. Use `WebGamesSDK.createGame` and `WebGamesLocales.he` in place of imports. The second script contains every language. The CLI's standalone install and feedback scripts default to English. For a shared live switcher, configure the dialogs on the same `createGame` instance.

The SDK's install and feedback dialogs follow the current language and direction. Existing drafts, retry IDs and report categories survive a switch. The host controls the language of its own content, browser-native prompts and static assets such as the manifest. Set `lang` and `dir` on your game container. Prefer CSS logical properties such as `margin-inline-start` so the layout can mirror.

## A language popup with your own button

The game chooses where the player switches languages and how it looks. The SDK supplies a native `<dialog>`, localized controls, selection, focus management and decorative SVGs. The SDK positions the close button. Your stylesheet controls the theme and trigger. The [Starlight example](https://rutmus.github.io/web-games-sdk/react/) keeps all its [theme rules](https://github.com/rutmus/web-games-sdk/blob/main/examples/react/style.css) in the game.

### Existing pages and CLI builds

Add a button anywhere in a page that uses `mountLanguages` or the generated `game-language.js`. Keep whichever slots fit your design. The SDK fills them as the language changes. Leave out the slots to use your own icon or copy.

```html
<button type="button" class="ship-menu" data-game-language-trigger>
  <img data-language-flag alt="" width="24" height="16" />
  <span data-language-label></span>
  <bdi data-language-name></bdi>
</button>
```

Multiple buttons share one popup. Each keeps its own styling and any explicit accessible name. The adapter also handles buttons added after launch. For a canvas menu, call `page.openPopup(canvas)` and `page.closePopup()` on the controller returned by `mountLanguages`. Use a focusable opener. The existing `data-game-language` placeholder still creates the native select. Both controls share the same saved choice and localized Automatic option. Use `page.automatic` to read the mode.

To scope a theme or hide flags in CLI builds, use `"languages": { "popup": { "className": "ship-picker", "flag": false } }`. The default `"languages": true` supports the same trigger with flags.

### Games using createGame

Bind a button directly to a game's existing translations. Only languages in `game.i18n.locales` appear. The game controls persistence through its existing `i18n.persist` setting.

```js
import { mountLanguagePopup } from '@rutmus/web-games-sdk/languages'

const picker = mountLanguagePopup(game.i18n, {
  parent: document.querySelector('#game'),
  className: 'ship-picker',
})
const unbind = picker.bind(document.querySelector('.ship-menu'))
// Alternatively, call picker.open(opener) from your own input handler.
// When removing a single button, call unbind(). On teardown, call picker.destroy().
```

The current option receives focus. Choosing a language updates the existing controller and closes the dialog. Escape, the backdrop, the localized close button and `picker.close()` dismiss it without a selection. Focus returns to the opener. The game decides whether to pause play.

Style `picker.dialog` with the class you pass or use these selectors. Put the rules in the game stylesheet.

```css
.ship-picker::backdrop {
  background: var(--sea-shadow);
}
.ship-picker [data-language-list] {
  display: grid;
  gap: 0.5rem;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 10rem), 1fr));
}
.ship-picker [data-language-option][aria-pressed='true'] {
  outline: 2px solid var(--gold);
}
```

The dialog has `data-language-popup` and follows the current `lang` and `dir`. Other hooks are `data-language-title`, `data-language-option="he"`, `data-language-flag`, `data-language-name`, `data-language-check` and `data-language-close`. Use logical spacing for right-to-left layouts. Keep focus visible.

### Upgrading the close button in 0.19

The popup includes one 44 × 44 CSS pixel button with an SVG X. It sits at the top right in LTR and top left in RTL. The translated name is in `aria-label`. Remove text-based checks, old footer spacing and any X drawn with pseudo-elements. Reserve space in the heading so the button clears the title. Set `--wg-language-close-top` and `--wg-language-close-end` for decorative frames. Both default to `8px`. The SVG uses the button's text color.

```css
.ship-picker [data-language-title] {
  padding-inline: 52px;
}
.ship-picker [data-language-close] {
  --wg-language-close-top: 10px;
  --wg-language-close-end: 10px;
  color: var(--gold);
  background: var(--sea-shadow);
  border: 2px solid currentColor;
  border-radius: 50%;
}
```

### Flags without a popup

```js
import { languageFlagSrc, languageName } from '@rutmus/web-games-sdk/flags'

const label = languageName('he') // עברית
const src = languageFlagSrc('he-IL') // Local SVG data URL
```

`languageFlags.he` contains the raw SVG. Bundlers can also resolve `@rutmus/web-games-sdk/flags/he.svg` as an asset. For hosts that block data URLs, copy the files from `dist/flags` and provide a local path for each tag through the `flag` option.

Flags are optional visual cues. Use native names to identify languages. Regional tags use the base language's flag by default. An unsupported tag gets its own label and no flag. Override the mapping with `flag: tag => tag === 'en-GB' ? '/icons/gb.svg' : languageFlagSrc(tag)`, return `undefined` for a single missing icon or use `flag: false` for text only. These options work with `mountLanguagePopup`, `useLanguagePopup` and the `popup` option of `mountLanguages`.

| Language | Default flag  | Language | Default flag |
| -------- | ------------- | -------- | ------------ |
| `en`     | United States | `he`     | Israel       |
| `ar`     | Saudi Arabia  | `es`     | Spain        |
| `pt`     | Brazil        | `fr`     | France       |
| `de`     | Germany       | `it`     | Italy        |
| `ru`     | Russia        | `ja`     | Japan        |
| `ko`     | South Korea   | `zh`     | China        |

The SVGs come from [country-flag-icons](https://www.npmjs.com/package/country-flag-icons/v/1.6.20). The [license notice](../LICENSE) ships with both packages.

## React

Render this inside a `GameProvider` with a stable config object. The [example](https://github.com/rutmus/web-games-sdk/blob/main/examples/react/main.tsx) keeps its score in React state. Changing the locale triggers a render without recreating the game.

```tsx
import { LanguageSelect, useI18n } from '@rutmus/web-games-sdk/react'

export function Menu() {
  const { t, locale, dir } = useI18n()
  return (
    <section lang={locale} dir={dir}>
      <LanguageSelect />
      <button>{t('play')}</button>
    </section>
  )
}
```

For a custom control, use `useLanguagePopup` inside the provider. The hook returns an open function and cleans up on unmount. Pass the triggering element so touch and keyboard users return to the same button.

```tsx
import { useI18n, useLanguagePopup } from '@rutmus/web-games-sdk/react'
import { languageFlagSrc, languageName } from '@rutmus/web-games-sdk/flags'

export function SwitchLanguage() {
  const { locale, t } = useI18n()
  const open = useLanguagePopup({ className: 'ship-picker' })
  const src = languageFlagSrc(locale)
  return (
    <button type="button" aria-haspopup="dialog" onClick={(event) => open(event.currentTarget)}>
      {src && <img src={src} alt="" width="24" height="16" />}
      {t('language')} · <bdi lang={locale}>{languageName(locale)}</bdi>
    </button>
  )
}
```

## Lookup and storage

- Without configuration the language is English. `locale` chooses an initial language. With `'auto'`, `game.init()` tries browser preferences in order. Before mounting, server rendering uses the configured fallback.
- With `persist: true`, a previously selected, still supported language takes precedence at initialization. Only an explicit `setLocale` writes the `sdk.locale` slot in the game's storage. A blocked or corrupt store does not prevent switching.
- Language tags use BCP 47 spelling such as `es-MX`. Lookup tries the selected tag, its parents, the fallback and its parents, then English. A missing key returns the key itself. Invalid dictionary tags throw during construction.
- Pass named values such as `t('greeting', { name: 'Sam' })` for `Hello, {name}!`. Use text nodes or ordinary React children. No HTML is required. Unfilled placeholders stay visible.
- Plural entries require `other` and can include `zero`, `one`, `two`, `few` and `many`. Pass a numeric `count`. The language of the matched message determines its plural rule, and the selected locale formats the numbers.

## Add a language picker to an existing page

The optional languages module provides one native picker for each empty
`data-game-language` placeholder. It translates exact English labels on the page,
including controls inserted after startup, without replacing the control nodes.
Use one controller per document. For new dynamic strings, numbers and plurals,
use the returned `i18n.t()` or the React hooks instead of matching rendered text.

```html
<div id="menu">
  <span data-game-language></span>
  <button>Play</button>
  <button>Choose a ship</button>
  <span data-language-ignore>Player name</span>
</div>
```

```js
import { mountLanguages } from '@rutmus/web-games-sdk/languages'

const page = mountLanguages({
  id: 'harbor',
  scope: '#menu',
  labels: { 'Choose a ship': { fr: 'Choisir un navire', es: 'Elegir barco' } },
})
// Programmatic equivalents of explicit selection and automatic detection.
page.choose('es')
page.followBrowser()
// When this page unmounts, call page.destroy().
```

To use the CLI, set `"languages": true` in the game configuration, or replace
`true` with an object containing `labels` and an optional CSS `scope`.
Load `<script defer src="/game-language.js"></script>` before the generated installer
and feedback scripts. Default standalone dialogs then share this page's language.
An explicit i18n instance on a game takes precedence. Without the option the
CLI ships no additional script. All language packs are bundled locally.

For server-rendered frameworks set `"hydrate": true` in the languages object.
When hydration finishes, set `document.documentElement.dataset.gameHydrated = ''`
and dispatch `document.dispatchEvent(new Event('game:hydrated'))`. This works
whether the language script or the hydration effect runs first.

The adapter checks browser preferences in order, matches regional tags to a
supported language, and falls back to English. It stores explicit choices in
the same versioned `sdk.locale` slot as the core. Automatic mode clears only
that preference and follows browser language changes. If storage is unavailable,
switching still works in the current document. The adapter sets the document
language and direction. Use `dir="ltr"` on coordinate-sensitive boards and
`dir="auto"` for player names. Mark user text, room codes, and other identifiers
with `data-language-ignore`. Only opted-in text and matching labels, titles,
alternative text and placeholders change. Input values, HTML, canvas art,
long descriptions and unlisted game text require game-specific localization.

## Game catalogs

Set `catalog: "/locales/{lang}.json"` in the options to `mountLanguages` or
the CLI's `languages` object. Serve one UTF-8 JSON file per supported
non-English language from that directory. Use a versioned directory when
publishing new text. English is always the source markup.

```json
{
  "labels": { "Copper pick": "Pioche en cuivre", "Coins": "Pièces" },
  "templates": { "{0} coins": "{0} pièces" },
  "compose": true
}
```

The adapter fetches the active language once per page. It keeps the built-in
controls usable if the file is unavailable. Put critical labels inline so they
are available immediately. Catalog keys take precedence once loaded. Use a
numbered placeholder once per value and keep those placeholders in the target,
in any order. Templates accept numbers with decimal or thousands separators.
Optional composition matches complete English phrases longest first. It leaves
a message unchanged if any word is unknown. Prefer explicit messages for prose
and inflection. Always mark user content with `data-language-ignore`.

For canvas and custom renderers, call the returned `text(source)` function.
Listen for `game:catalog-ready` on the document to repaint using
`event.detail.text` and `event.detail.lang`. The document emits
`game:catalog-error` if loading fails. No player data is sent to translators.
