import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement as h, StrictMode, act } from 'react'
import { createRoot } from 'react-dom/client'
import { JSDOM } from 'jsdom'
import { GameProvider, InstallButton, FeedbackButton } from '../dist/react.js'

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
