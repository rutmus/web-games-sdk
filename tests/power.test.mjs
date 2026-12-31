import { test } from 'node:test'
import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import {
  batterySaver,
  setBatterySaver,
  batterySaverLabel,
  bindBatterySaver,
  createFrameGate,
  visiblePoll,
  pauseAudioWhenHidden,
} from '../dist/power.js'
import { createAudioBus } from '../dist/audio.js'
const dom = new JSDOM('<input type="checkbox">', {
  url: 'https://example.org/',
  pretendToBeVisual: true,
})
globalThis.window = dom.window
globalThis.document = window.document
function visible(show) {
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    value: show ? 'visible' : 'hidden',
  })
  Object.defineProperty(document, 'hidden', { configurable: true, value: !show })
  document.dispatchEvent(new window.Event('visibilitychange'))
}
test('paint rate is independent of refresh and input can force a draw', () => {
  assert.throws(() => createFrameGate(0))
  assert.equal(batterySaver(), false)
  const g = createFrameGate()
  for (const hz of [60, 120]) {
    g.reset()
    assert.equal(
      Array.from({ length: hz }, (_, k) => g.due((k * 1000) / hz)).filter(Boolean).length,
      20,
    )
  }
  assert.equal(g.due(951, true), true)
  assert.equal(g.due(952), false)
  assert.equal(g.due(NaN), false)
  const box = document.querySelector('input')
  const remove = bindBatterySaver(box)
  box.click()
  assert.equal(batterySaver(), true)
  assert.equal(window.localStorage.getItem('web-games:battery-saver:v1'), '1')
  assert.equal(g.due(1001), false)
  assert.equal(g.due(1051), true)
  assert.equal(batterySaverLabel('he-IL'), 'חיסכון בסוללה')
  setBatterySaver(false)
  assert.equal(box.checked, false)
  remove()
  box.click()
  assert.equal(batterySaver(), false)
})
test('polls wait for visibility and coalesce wake during an in-flight read', async () => {
  visible(false)
  let calls = 0,
    finish
  const stop = visiblePoll(() => {
    calls++
    return new Promise((r) => {
      finish = r
    })
  }, 5000)
  assert.equal(calls, 0)
  visible(true)
  visible(false)
  visible(true)
  assert.equal(calls, 1)
  finish()
  await new Promise((r) => setTimeout(r, 20))
  assert.equal(calls, 2)
  stop()
  finish()
  visible(false)
  visible(true)
  assert.equal(calls, 2)
})
test('audio only resumes an owned pause and detaches on disposal', async () => {
  let log = []
  const ctx = {
    state: 'running',
    async suspend() {
      log.push('pause')
      this.state = 'suspended'
    },
    async resume() {
      log.push('resume')
      this.state = 'running'
    },
    async close() {
      this.state = 'closed'
    },
  }
  const bus = createAudioBus({ context: () => ctx, pauseWhenHidden: true })
  bus.acquire()
  visible(false)
  visible(false)
  assert.equal(await bus.unlock(), false)
  visible(true)
  assert.deepEqual(log, ['pause', 'resume'])
  await bus.destroy()
  ctx.state = 'suspended'
  const off = pauseAudioWhenHidden(ctx)
  visible(false)
  visible(true)
  off()
  assert.equal(log.length, 2)
})
