import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { JSDOM } from 'jsdom'
import {
  acquireAudioContext,
  readSaveJSON,
  writeSaveJSON,
  createAudioBus,
  createSaveAdapter,
  createSaveSlot,
  createToggle,
  mountSettings,
  settingSwitch,
} from '../dist/player.js'

function fixture(entries = {}) {
  const data = new Map(Object.entries(entries))
  const backend = {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => data.set(k, v),
    removeItem: (k) => data.delete(k),
  }
  return { data, backend, storage: createSaveAdapter('old.', backend) }
}
test('raw scores, JSON progress and unknown fields round trip without an envelope', () => {
  const { storage, data } = fixture({
    'old.high': '11',
    'old.run': '{"chapter":4,"other":5}',
    'old.bad': '{',
    'old.zero': '0',
  })
  assert.equal(storage.readText('high'), '11')
  assert.equal(storage.readJSON('zero', 1), 0)
  const run = storage.readJSON('run', null)
  assert.equal(storage.readJSON('bad', 'none'), 'none')
  assert.equal(storage.writeJSON('bad', {}), false)
  assert.equal(data.get('old.bad'), '{')
  assert.equal(storage.writeJSON('run', undefined), false)
  assert.equal(storage.writeJSON('run', 1n), false)
  assert.equal(storage.writeJSON('run', { ...run, chapter: 6 }), true)
  assert.deepEqual(JSON.parse(data.get('old.run')), { chapter: 6, other: 5 })
  storage.writeText('high', 15)
  assert.equal(data.get('old.high'), '15')
  assert.equal(data.size, 4)
})
test('access failures fall back for preferences and propagate for transaction-aware games', () => {
  const s = createSaveAdapter('', () => {
    throw Error('private')
  })
  assert.throws(() => s.getItem('x'), /private/)
  assert.throws(() => s.setItem('x', ''), /private/)
  assert.equal(s.writeText('x', 'n'), false)
  assert.equal(s.readJSON('x', 44), 44)
  assert.equal(s.writeJSON('x', 44), false)
  assert.equal(createToggle(s, 'x', { fallback: true }).get(), true)
  assert.equal(createToggle(s, 'x', { fallback: true }).set(false), false)
  assert.equal(createSaveSlot({ ...slot, storage: s }).read().status, 'unavailable')
})
test('toggle supports string, inverted and JSON boolean settings with no startup writes', () => {
  for (const [on, off] of [
    ['1', '0'],
    ['yes', 'no'],
    ['off', 'on'],
    ['true', 'false'],
    ['false', 'true'],
  ]) {
    const { storage, data } = fixture({ 'old.volume': off })
    const toggle = createToggle(storage, 'volume', { fallback: true, on, off })
    assert.equal(toggle.get(), false)
    assert.equal(data.get('old.volume'), off)
    assert.equal(toggle.set(true), true)
    assert.equal(data.get('old.volume'), on)
    data.set('old.volume', 'new-mode')
    assert.equal(toggle.set(false), false)
    assert.equal(data.get('old.volume'), 'new-mode')
  }
})
const slot = {
  key: 'new',
  legacyKey: 'prior',
  version: 2,
  valid: (v) => Number.isInteger(v?.stage),
  migrate: (v, from) => ({ stage: v + 1, from }),
}
test('legacy migration requires explicit commit and preserves original and sibling bytes', () => {
  const { data, storage } = fixture({ 'old.prior': '4', other: '100' })
  const api = createSaveSlot({ ...slot, storage })
  const snap = api.read()
  assert.equal(snap.status, 'migrated')
  assert.deepEqual(snap.data, { stage: 5, from: 0 })
  assert.equal(data.size, 2)
  assert.equal(snap.commit({ stage: '5' }), false)
  assert.ok(snap.commit(snap.data))
  assert.equal(data.get('old.prior'), '4')
  assert.equal(data.get('other'), '100')
  assert.equal(snap.commit({ stage: 9 }), false)
  assert.equal(api.read().status, 'ready')
  assert.deepEqual(JSON.parse(data.get('old.new')), { version: 2, data: snap.data })
})
test('refuses stale, invalid, failed and forward migrations', () => {
  const { data, storage } = fixture()
  const api = createSaveSlot({ ...slot, storage })
  const empty = api.read()
  assert.equal(empty.status, 'missing')
  data.set('old.prior', '2')
  assert.equal(empty.commit({ stage: 1 }), false)
  const a = api.read()
  data.set('old.new', '{"version":1,"data":2}')
  assert.equal(a.commit(a.data), false)
  const b = api.read()
  assert.equal(b.data.from, 1)
  data.set('old.new', '{"version":2,"data":{"stage":19}}')
  assert.equal(b.commit(b.data), false)
  for (const [raw, expected] of [
    ['{', 'invalid'],
    ['{"version":3,"data":24}', 'future'],
    ['{"version":2,"data":24}', 'invalid'],
    ['{"version":1}', 'invalid'],
  ]) {
    data.set('old.new', raw)
    assert.deepEqual(api.read(), { status: expected })
    assert.equal(data.get('old.new'), raw)
  }
  data.set('old.new', '{"version":1,"data":3}')
  assert.equal(
    createSaveSlot({
      ...slot,
      storage,
      migrate: () => {
        throw Error()
      },
    }).read().status,
    'invalid',
  )
  assert.equal(createSaveSlot({ ...slot, storage, migrate: undefined }).read().status, 'invalid')
})
test('a quota failure leaves the previous slot readable', () => {
  const { data, storage } = fixture({ 'old.new': '{"version":2,"data":{"stage":7}}' })
  storage.setItem = () => {
    throw Error('quota')
  }
  const snap = createSaveSlot({ ...slot, storage }).read()
  assert.equal(snap.commit({ stage: 8 }), false)
  assert.equal(JSON.parse(data.get('old.new')).data.stage, 7)
})
test('menu reflects stored state, reports refused changes and removes listeners on destroy', () => {
  const { window } = new JSDOM('<body/>')
  const { storage } = fixture({ 'old.mute': 'false' })
  let actions = 0
  const opts = {
    parent: window.document.body,
    title: 'Options',
    items: [
      { label: '<mute>', ...createToggle(storage, 'mute', { fallback: true }) },
      { label: 'locked', get: () => false, set: () => false },
      { label: 'help', action: () => actions++ },
    ],
  }
  const menu = mountSettings(opts)
  const dialog = menu.dialog
  dialog.showModal = () => {
    dialog.open = true
  }
  dialog.close = () => {
    dialog.open = false
  }
  menu.open()
  const [toggle, locked, help] = dialog.querySelectorAll('button')
  assert.equal(toggle.getAttribute('aria-checked'), 'false')
  assert.equal(toggle.children.length, 0)
  toggle.click()
  assert.equal(toggle.getAttribute('aria-checked'), 'true')
  assert.equal(storage.getItem('mute'), 'true')
  locked.click()
  assert.match(dialog.querySelector('[role=status]').textContent, /save/)
  help.click()
  assert.equal(dialog.open, false)
  menu.destroy()
  help.click()
  menu.open()
  assert.equal(actions, 1)
  assert.equal(dialog.isConnected, false)
  assert.equal(settingSwitch('sound', true)['aria-checked'], true)
  window.close()
})
test('audio is lazy, preserves volume through mute, resumes once and disposes safely', async () => {
  let count = 0,
    resumes = 0,
    closes = 0
  const audio = createAudioBus({
    volume: 0.4,
    muted: true,
    context: () => {
      count++
      return {
        state: 'suspended',
        async resume() {
          this.state = 'running'
          resumes++
        },
        createGain: () => ({ gain: { value: 1 }, connect() {} }),
        async close() {
          closes++
          this.state = 'closed'
        },
      }
    },
  })
  assert.equal(count, 0)
  assert.equal(await audio.unlock(), true)
  assert.equal(await audio.unlock(), true)
  assert.equal(audio.output().gain.value, 0)
  audio.setMuted(false)
  assert.equal(audio.output().gain.value, 0.4)
  audio.setVolume(2)
  assert.equal(audio.output().gain.value, 1)
  assert.equal(count, 1)
  assert.equal(resumes, 1)
  await audio.destroy()
  await audio.destroy()
  assert.equal(closes, 1)
  assert.equal(
    await createAudioBus({
      context() {
        throw Error()
      },
    }).unlock(),
    false,
  )
})
test('both standalone player builds load without storage or browser globals', async () => {
  const ctx = {}
  runInNewContext(readFileSync('dist/player.global.js', 'utf8'), ctx)
  const esm = await import('../dist/player.bundle.mjs')
  assert.deepEqual(Object.keys(ctx.GamePlayer).sort(), Object.keys(esm).sort())
  for (const api of [ctx.GamePlayer, esm])
    assert.equal(api.createSaveAdapter().readText('a', 'b'), 'b')
})

test('existing dialog ownership survives remounts and restores focus without changing settings', async () => {
  const { openSettingsPanel } = await import('../dist/settings.js')
  const { window } = new JSDOM(
    '<body style="overflow:auto"><button>Menu</button><dialog><input></dialog></body>',
  )
  const doc = window.document,
    dialog = doc.querySelector('dialog'),
    opener = doc.querySelector('button')
  dialog.showModal = () => {
    dialog.open = true
  }
  dialog.close = () => {
    dialog.open = false
  }
  const cleanup = openSettingsPanel(dialog, { opener, focus: 'input', lockScroll: true })
  assert.equal(doc.activeElement, dialog.querySelector('input'))
  assert.equal(doc.body.style.overflow, 'hidden')
  cleanup()
  cleanup()
  assert.equal(doc.activeElement, opener)
  assert.equal(doc.body.style.overflow, 'auto')
  const again = openSettingsPanel(dialog, { opener, lockScroll: true })
  dialog.dispatchEvent(new window.Event('close'))
  assert.equal(dialog.open, true)
  dialog.close()
  dialog.dispatchEvent(new window.Event('close'))
  assert.equal(doc.body.style.overflow, 'auto')
  again()
  window.close()
})

test('minimal primitives keep transaction failures observable and recover closed contexts', () => {
  const { backend, data } = fixture({ x: '{' })
  assert.equal(readSaveJSON(null, 'x'), null)
  assert.equal(readSaveJSON(backend, 'x'), null)
  assert.equal(data.get('x'), '{')
  assert.throws(() => writeSaveJSON(backend, 'x', undefined))
  assert.throws(
    () =>
      writeSaveJSON(
        {
          setItem() {
            throw Error('quota')
          },
        },
        'x',
        {},
      ),
    /quota/,
  )
  writeSaveJSON(backend, 'x', false)
  assert.equal(readSaveJSON(backend, 'x'), false)
  class Legacy {}
  const ctx = acquireAudioContext(null, { webkitAudioContext: Legacy })
  assert.equal(acquireAudioContext(ctx, {}), ctx)
  ctx.state = 'closed'
  assert.notEqual(acquireAudioContext(ctx, { AudioContext: Legacy }), ctx)
  assert.throws(() => acquireAudioContext(undefined, {}), /unavailable/)
})
