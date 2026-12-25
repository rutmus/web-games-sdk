import { he } from '../dist/locales.js'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement as h, StrictMode, act, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { JSDOM } from 'jsdom'
import {
  GameProvider,
  InstallButton,
  FeedbackButton,
  LanguageSelect,
  useLanguagePopup,
  useI18n,
} from '../dist/react.js'

test('React StrictMode cleans up and remounts both dialog controllers', async (t) => {
  const dom = new JSDOM('<main></main>', { url: 'https://example.test/?install=1&room=ABC#invite' })
  const w = dom.window
  const originals = {}
  for (const [key, val] of Object.entries({
    window: w,
    document: w.document,
    location: w.location,
    history: w.history,
    navigator: w.navigator,
    Element: w.Element,
    matchMedia: () => Object.assign(new w.EventTarget(), { matches: false }),
    IS_REACT_ACT_ENVIRONMENT: true,
  })) {
    originals[key] = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { configurable: true, value: val })
  }
  w.HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
  w.HTMLDialogElement.prototype.close = function () {
    this.open = false
  }
  t.after(() => {
    dom.window.close()
    for (const [key, desc] of Object.entries(originals)) {
      if (desc) Object.defineProperty(globalThis, key, desc)
      else delete globalThis[key]
    }
  })
  const root = createRoot(document.querySelector('main'))
  const config = {
    id: 'sample',
    name: 'Example',
    feedback: { icon: '/i.png', submit: () => 200 },
    install: { icon: '/i.png' },
  }
  await act(async () =>
    root.render(
      h(StrictMode, null, h(GameProvider, { config }, h(InstallButton), h(FeedbackButton))),
    ),
  )
  const bootDialog = document.querySelector('body>div')?.shadowRoot?.querySelector('dialog')
  assert.equal(bootDialog?.open, true, 'the install deep link must survive a StrictMode remount')
  assert.equal(location.search + location.hash, '?room=ABC#invite')
  bootDialog.close()
  const buttons = document.querySelectorAll('main button')
  buttons[0].click()
  assert.equal(document.querySelectorAll('body>div').length, 1)
  assert.equal(bootDialog.open, true)
  bootDialog.close()
  buttons[1].click()
  assert.equal(document.querySelectorAll('.ph-block').length, 1)
  assert.equal(document.querySelector('.ph-block').shadowRoot.querySelector('dialog').open, true)
  await act(async () => root.unmount())
  assert.equal(document.querySelectorAll('body>div').length, 0)
})

test('LanguageSelect updates hooks and default buttons without resetting custom controls', async (t) => {
  const dom = new JSDOM('<main></main>', { url: 'https://example.test/' })
  const originals = new Map()
  for (const [key, value] of Object.entries({
    window: dom.window,
    document: dom.window.document,
    IS_REACT_ACT_ENVIRONMENT: true,
  })) {
    originals.set(key, Object.getOwnPropertyDescriptor(globalThis, key))
    Object.defineProperty(globalThis, key, { value, configurable: true })
  }
  const root = createRoot(document.querySelector('main'))
  t.after(async () => {
    await act(async () => root.unmount())
    dom.window.close()
    for (const [key, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor)
      else delete globalThis[key]
    }
  })
  const config = { id: 'taps', name: 'Taps', viewport: false, i18n: { messages: { he } } }
  function Score() {
    const { locale, dir, t } = useI18n()
    const [count, add] = useState(0)
    return h(
      'button',
      { lang: locale, dir, onClick: () => add(count + 1) },
      t('score') + ' ' + count,
    )
  }
  await act(async () =>
    root.render(
      h(
        StrictMode,
        null,
        h(
          GameProvider,
          { config },
          h(LanguageSelect),
          h(Score),
          h(InstallButton),
          h(FeedbackButton),
          h(InstallButton, null, 'Custom'),
        ),
      ),
    ),
  )
  const select = document.querySelector('select')
  const buttons = document.querySelectorAll('button')
  assert.equal(select.options.length, 2)
  assert.equal(select.value, 'en')
  await act(async () => buttons[0].click())
  await act(async () => {
    select.value = 'he'
    select.dispatchEvent(new dom.window.Event('change', { bubbles: true }))
  })
  assert.equal(select.getAttribute('aria-label'), he.language)
  assert.equal(buttons[0].dir, 'rtl')
  assert.equal(buttons[0].lang, 'he')
  assert.deepEqual(
    [...buttons].map((b) => b.textContent),
    [he.score + ' 1', he.installGame, he.feedback, 'Custom'],
  )
})

test('a React game owns the trigger and keeps its popup across renders in StrictMode', async (t) => {
  const { window: w } = new JSDOM('<main></main>', { url: 'https://example.test/' })
  for (const [key, value] of Object.entries({
    window: w,
    document: w.document,
    IS_REACT_ACT_ENVIRONMENT: true,
  })) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { value, configurable: true })
    t.after(() => {
      if (original) Object.defineProperty(globalThis, key, original)
      else delete globalThis[key]
    })
  }
  t.after(() => w.close())
  w.HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
  w.HTMLDialogElement.prototype.close = function () {
    this.open = false
  }
  const root = createRoot(w.document.querySelector('main'))
  const config = { id: 'stars', name: 'Stars', viewport: false, i18n: { messages: { he } } }
  function Switch({ score }) {
    const { locale } = useI18n()
    const open = useLanguagePopup({ className: 'custom', flag: (tag) => '/assets/' + tag + '.svg' })
    return h('button', { onClick: (e) => open(e.currentTarget) }, locale + ' ' + score)
  }
  const render = (score) =>
    act(async () =>
      root.render(h(StrictMode, null, h(GameProvider, { config }, h(Switch, { score })))),
    )
  await render(1)
  const button = document.querySelector('main button')
  assert.equal(document.querySelector('dialog'), null)
  await act(async () => button.click())
  const dialog = document.querySelector('dialog.custom')
  await render(2)
  assert.equal(dialog.open, true)
  assert.equal(dialog.querySelector('img').getAttribute('src'), '/assets/en.svg')
  await act(async () => dialog.querySelector('[data-language-option=he]').click())
  assert.equal(button.textContent, 'he 2')
  assert.equal(dialog.open, false)
  await act(async () => button.click())
  assert.equal(document.querySelectorAll('dialog').length, 1)
  assert.equal(document.querySelector('dialog').dir, 'rtl')
  await act(async () => root.unmount())
  assert.equal(document.querySelector('dialog'), null)
})
