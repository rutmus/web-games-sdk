import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { runInContext } from 'node:vm'
import { JSDOM } from 'jsdom'

// Exercise the example's own inline code against the actual browser bundle.
// A manual clock keeps the tests deterministic and avoids waiting between taps.
function openGame(t, saved, blocked = false) {
  const html = readFileSync('examples/hello-world/index.html', 'utf8')
  const dom = new JSDOM(html, { url: 'https://game.example/', runScripts: 'outside-only' })
  const w = dom.window
  t.after(() => w.close())
  if (saved) w.localStorage.setItem('hello-world:best-ms', saved)
  if (blocked)
    Object.defineProperty(w, 'localStorage', {
      get() {
        throw new Error('Unavailable')
      },
    })
  let pending,
    now = 100
  w.performance.now = () => now
  w.setTimeout = (fn) => {
    pending = fn
    return 1
  }
  w.clearTimeout = () => {
    pending = undefined
  }
  for (const script of w.document.scripts) {
    const code = script.src
      ? readFileSync('.' + new URL(script.src).pathname, 'utf8')
      : script.textContent
    runInContext(code, dom.getInternalVMContext())
  }
  const button = w.document.querySelector('button')
  return {
    w,
    button,
    label: () => button.textContent.trim(),
    record: () => w.document.querySelector('strong').textContent,
    wake() {
      const fn = pending
      pending = undefined
      fn?.()
    },
    play(ms) {
      button.click()
      assert.equal(this.label(), 'Wait…')
      this.wake()
      assert.equal(this.label(), 'Hello!')
      now += ms
      button.click()
      assert.equal(w.document.querySelector('output').textContent, 'Your time was ' + ms + ' ms')
    },
  }
}

test('Hello World cancels false starts and never saves an early tap', (t) => {
  const game = openGame(t)
  game.button.click()
  game.button.click()
  game.wake()
  assert.equal(game.label(), 'Try again')
  assert.equal(game.w.localStorage.length, 0)
  game.play(210)
  assert.equal(game.record(), '210 ms')
})

test('Hello World keeps the fastest result across rounds and reloads', (t) => {
  const game = openGame(t)
  game.play(250)
  game.play(330)
  assert.equal(game.record(), '250 ms')
  game.play(160)
  const saved = game.w.localStorage.getItem('hello-world:best-ms')
  const reopened = openGame(t, saved)
  assert.equal(reopened.record(), '160 ms')
  reopened.play(200)
  assert.equal(reopened.record(), '160 ms')
})

test('Hello World still plays with blocked or invalid storage', (t) => {
  const blocked = openGame(t, null, true)
  blocked.play(190)
  blocked.play(340)
  assert.equal(blocked.record(), '190 ms')
  const broken = openGame(t, JSON.stringify({ version: 1, data: 'wrong' }))
  assert.equal(broken.record(), '—')
  broken.play(220)
  assert.equal(broken.record(), '220 ms')
})

test('Hello World cancels the timer and restores the viewport on back navigation', (t) => {
  const game = openGame(t)
  const { w } = game
  const height = () => w.document.documentElement.style.getPropertyValue('--game-height')
  assert.ok(height())
  game.button.click()
  w.dispatchEvent(new w.PageTransitionEvent('pagehide', { persisted: true }))
  assert.equal(height(), '')
  game.wake()
  assert.equal(game.label(), 'Start')
  w.dispatchEvent(new w.PageTransitionEvent('pageshow', { persisted: true }))
  assert.ok(height())
  game.play(200)
})
