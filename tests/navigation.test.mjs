import test from 'node:test'
import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import { mountBackNavigation, registerBackLayer, isGameBackState } from '../dist/navigation.js'

function fixture(t, opts = {}) {
  const { window: w } = new JSDOM('<body><button>Home</button></body>', {
    url: 'https://example.test/play',
  })
  const h = w.history,
    steps = []
  h.replaceState({ router: 42 }, '')
  const nav = mountBackNavigation({ window: w, steps: () => steps, ...opts })
  t.after(() => {
    nav.destroy()
    w.close()
  })
  const pop = () =>
    new Promise((resolve) => w.addEventListener('popstate', resolve, { once: true }))
  const back = async () => {
    const event = pop()
    h.back()
    await event
    await Promise.resolve()
  }
  const panel = (root = w.document.body) => {
    const el = w.document.createElement('dialog')
    root.append(el)
    const button = w.document.createElement('button')
    el.append(button)
    el.open = true
    el.close = () => {
      el.open = false
    }
    button.focus()
    return el
  }
  return { w, h, steps, nav, back, pop, panel }
}
test('one entry per active step, Home has no sentinel and router data survives', async (t) => {
  const { w, h, steps, nav, back } = fixture(t)
  assert.equal(h.length, 1)
  assert.equal(isGameBackState(h.state), true)
  assert.equal(isGameBackState(null), false)
  const close = () => {
    steps.pop()
    nav.sync()
  }
  for (let i = 0; i < 3; i++) {
    steps.push(close)
    nav.sync()
    nav.sync()
  }
  assert.equal(h.length, 4)
  assert.equal(w.location.href, 'https://example.test/play')
  for (let i = 2; i >= 0; i--) {
    await back()
    assert.equal(steps.length, i)
  }
  assert.equal(h.state.router, 42)
  assert.equal(h.state.__rutmusBack.depth, 0)
})
test('explicit Close, reopen during a pending traversal and Home', async (t) => {
  const { h, steps, nav, back, pop } = fixture(t)
  const close = () => {
    steps.pop()
    nav.sync()
  }
  steps.push(close, close)
  nav.sync()
  let done = pop()
  close()
  steps.push(close)
  nav.sync()
  await done
  assert.equal(h.state.__rutmusBack.depth, 2)
  await back()
  assert.equal(steps.length, 1)
  done = pop()
  close()
  await done
  assert.equal(h.state.__rutmusBack.depth, 0)
})
test('confirmation can cancel Back and an inner replay returns to the same dialog', async (t) => {
  const { w, h, steps, nav, panel, back } = fixture(t)
  steps.push(() => {
    panel()
    nav.sync()
  })
  nav.sync()
  await back()
  const dialog = w.document.querySelector('dialog')
  assert.ok(dialog.open)
  const unregister = registerBackLayer(() => unregister(), w)
  await Promise.resolve()
  await back()
  assert.ok(dialog.open)
  await back()
  assert.equal(dialog.open, false)
  assert.equal(h.state.__rutmusBack.depth, 1)
})
test('shadow dialogs, veto, native dismissal and teardown', async (t) => {
  const { w, h, panel, back, pop, nav } = fixture(t)
  const host = w.document.createElement('div')
  w.document.body.append(host)
  const d = panel(host.attachShadow({ mode: 'open' }))
  await Promise.resolve()
  d.addEventListener('cancel', (e) => e.preventDefault(), { once: true })
  await back()
  nav.sync()
  assert.equal(d.open, true)
  await back()
  assert.equal(d.open, false)
  const next = panel()
  await Promise.resolve()
  const done = pop()
  next.close()
  await done
  assert.equal(h.state.__rutmusBack.depth, 0)
  nav.destroy()
  panel()
  await Promise.resolve()
  assert.equal(h.state.__rutmusBack.depth, 0)
})
test('existing router can own selected dialogs', async (t) => {
  const { h, panel } = fixture(t, { dialogs: () => false })
  panel()
  await Promise.resolve()
  assert.equal(h.length, 1)
})
