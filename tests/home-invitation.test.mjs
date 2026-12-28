import { test } from 'node:test'
import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import { privacyScript } from '../dist/privacy.js'
import { discoveryScript } from '../dist/discovery.js'
const policyUrl = 'https://example.org/privacy'
const origin = 'https://orbit.example'
const key = 'game.stats.orbit.v1',
  pending = key + '.invitation.pending'
const config = {
  id: 'orbit',
  token: 'phc_' + 'test',
  url: origin + '/',
  invitation: { name: 'Orbit', brand: 'Studio', replayNotice: policyUrl, home: { policyUrl } },
}
function page(t, { hash = '', stored = {}, lang = 'en', block = false } = {}) {
  const { window: w } = new JSDOM('<body><main></main></body>', {
    url: origin + '/' + hash,
    pretendToBeVisual: true,
    runScripts: 'outside-only',
  })
  const d = w.document,
    main = d.querySelector('main')
  d.documentElement.lang = lang
  w.HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
  w.HTMLDialogElement.prototype.close = function () {
    this.open = false
  }
  w.fetch = async () => ({})
  w.navigator.globalPrivacyControl = block
  const timers = new Set()
  const delay = w.setTimeout.bind(w),
    reject = w.clearTimeout.bind(w)
  w.setTimeout = (fn, ms) => {
    if (ms !== 1100) return delay(fn, ms)
    timers.add(fn)
    return fn
  }
  w.clearTimeout = (id) => {
    timers.delete(id)
    if (typeof id !== 'function') reject(id)
  }
  const tick = async () => {
    await Promise.resolve()
    for (const fn of [...timers]) {
      timers.delete(fn)
      fn()
    }
    await Promise.resolve()
  }
  Object.assign(w.localStorage, stored)
  w.eval(
    privacyScript({
      id: 'orbit',
      origins: [origin],
      simple: true,
      countsByDefault: true,
      replayNotice: policyUrl,
      providerName: 'Studio',
    }),
  )
  w.eval(discoveryScript(config, true))
  t.after(() => {
    w.gamePrivacy.destroy()
    w.close()
  })
  return {
    w,
    d,
    main,
    tick,
    timers,
    card: () => d.querySelector('[data-game-invitation]'),
    emit: (e) => w.dispatchEvent(new w.Event('game:' + e)),
  }
}
test('third start plus intermission queues without interrupting the result, rematch, or another dialog', async (t) => {
  const { main, card, w, timers, tick, emit, d } = page(t)
  for (let i = 0; i < 2; i++) {
    emit('start')
    emit('intermission')
  }
  main.dataset.gameHome = ''
  await tick()
  assert.equal(card(), null)
  main.removeAttribute('data-game-home')
  emit('start')
  assert.equal(w.localStorage.getItem(pending), null)
  emit('intermission')
  assert.equal(w.localStorage[pending], '1')
  await tick()
  assert.equal(card(), null)
  main.dataset.gameHome = ''
  await Promise.resolve()
  assert.equal(timers.size, 1)
  assert.equal(card(), null)
  main.removeAttribute('data-game-home')
  emit('start')
  await tick()
  assert.equal(card(), null)
  const other = d.createElement('dialog')
  other.open = true
  d.body.append(other)
  main.dataset.gameHome = ''
  await tick()
  assert.equal(card(), null)
  other.remove()
  await tick()
  assert.ok(card().open)
  assert.equal(card().querySelector('h2').textContent, 'Help improve Orbit')
  assert.doesNotMatch(card().textContent, /posthog|record/i)
  assert.equal(card().querySelector('a').href, policyUrl)
  card().querySelectorAll('button')[1].click()
  assert.equal(card(), null)
  assert.equal(w.localStorage[key + '.choice'], 'allowed')
  assert.equal(JSON.parse(w.localStorage[key]).replayNotice, undefined)
  assert.equal(w.localStorage.getItem(pending), null)
  w.gamePrivacy.open()
  assert.doesNotMatch(d.querySelector('#rp-disclosure').textContent, /posthog/i)
  assert.match(d.querySelector('#rp-disclosure').textContent, /Recording is off/)
})
test('pending survives a later visit, escape declines and decisions in another tab dismiss', async (t) => {
  for (const other of [true, false]) {
    const { main, card, w, tick } = page(t, { stored: { [pending]: '1' }, lang: 'he-IL' })
    main.dataset.gameHome = ''
    await tick()
    assert.equal(card().dir, 'rtl')
    if (other) {
      w.localStorage[key + '.choice'] = 'declined'
      w.dispatchEvent(new w.StorageEvent('storage', { key: key + '.choice' }))
    } else card().dispatchEvent(new w.Event('cancel'))
    assert.equal(card(), null)
    assert.equal(w.localStorage[key + '.choice'], 'declined')
    assert.equal(w.localStorage.getItem(key), null)
  }
})
test('all language variants render on Home and review never sets a choice', async (t) => {
  for (const lang of 'en he ar fr de it ru es pt ja ko zh hu nl fa el tr pl ro cs uk mk sr bg'.split(
    ' ',
  )) {
    const { main, card, w, tick } = page(t, { lang, hash: '#privacy-preview' })
    await tick()
    assert.equal(card(), null)
    main.dataset.gameHome = ''
    await tick()
    assert.equal(card().lang, lang)
    assert.equal(card().dir, ['he', 'ar', 'fa'].includes(lang) ? 'rtl' : 'ltr')
    assert.equal(card().querySelectorAll('button').length, 2)
    assert.ok(card().textContent.includes('Orbit'))
    card().querySelectorAll('button')[1].click()
    assert.equal(w.localStorage.length, 0)
    assert.equal(card(), null)
  }
})
test('blocked signals, saved decisions and invalid policy destinations never prompt', async (t) => {
  for (const opts of [
    { block: true },
    { stored: { [pending]: '1', [key + '.choice']: 'declined' } },
    { stored: { [key]: JSON.stringify({ id: 'existing', until: Date.now() + 30000 }) } },
  ]) {
    const { main, card, emit, tick } = page(t, opts)
    for (let i = 0; i < 4; i++) {
      emit('start')
      emit('intermission')
    }
    main.dataset.gameHome = ''
    await tick()
    assert.equal(card(), null)
  }
  assert.throws(() =>
    discoveryScript({
      ...config,
      invitation: { ...config.invitation, home: { policyUrl: 'javascript:alert(1)' } },
    }),
  )
})
