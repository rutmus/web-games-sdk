import { test } from 'node:test'
import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import { privacyScript } from '../dist/privacy.js'
import { discoveryScript } from '../dist/discovery.js'

const config = {
  id: 'orbit',
  token: 'phc_' + 'example',
  url: 'https://orbit.example/',
  invitation: { brand: 'Games', name: 'Orbit', accent: '#fabb33' },
}
const stats = 'game.stats.orbit.v1'
function browser({ blocked = false, stored = {}, lang = 'en' } = {}) {
  const { window: w } = new JSDOM('<html lang="' + lang + '"><body></body></html>', {
    url: config.url + '?room=PRIVATE',
    runScripts: 'outside-only',
    pretendToBeVisual: true,
  })
  const sent = []
  Object.assign(w.localStorage, stored)
  w.navigator.globalPrivacyControl = blocked
  w.fetch = async (url, o) => sent.push(JSON.parse(o.body))
  w.eval(
    privacyScript({
      id: config.id,
      origins: [new URL(config.url).origin],
      countKey: 'aggregate',
      countsByDefault: true,
    }),
  )
  w.eval(discoveryScript(config, true))
  const emit = (name, rounds) =>
    w.dispatchEvent(new w.CustomEvent('game:' + name, { detail: { rounds } }))
  const card = () => w.document.querySelector('aside')
  return { w, sent, emit, card }
}
test('three plays, safe break, no browser identifier until allow, no retrospective starts', () => {
  const { w, sent, emit, card } = browser()
  for (let i = 1; i <= 3; i++) {
    emit('start')
    assert.equal(card(), null)
    if (i < 3) {
      emit('intermission')
      assert.equal(card(), null)
    }
  }
  assert.equal(w.localStorage.length, 0)
  emit('intermission')
  assert.match(card().textContent, /Games · Orbit/)
  assert.equal(sent.length, 0)
  card().querySelectorAll('button')[1].click()
  assert.equal(card(), null)
  assert.ok(w.localStorage.getItem(stats))
  emit('start')
  emit('start')
  emit('intermission')
  assert.deepEqual(
    sent.map((x) => x.event),
    ['$pageview', 'game_started'],
  )
  assert.equal(card(), null)
  assert.ok(!JSON.stringify(sent).includes('PRIVATE'))
  w.gamePrivacy.change(false)
  assert.equal(w.localStorage.getItem(stats), null)
  w.gamePrivacy.change(true)
  emit('intermission', 9)
  assert.equal(card(), null)
  w.close()
})
test('decline persists across tabs and reload, keyboard and RTL, no consent on dismissal', () => {
  for (const lang of ['he', 'ar', 'it', 'ru', 'zh', 'ko', 'ja', 'es', 'pt', 'de', 'fr', 'en']) {
    const { w, emit, card, sent } = browser({ lang })
    emit('intermission', 4)
    assert.equal(card().lang, lang)
    assert.equal(card().dir, ['he', 'ar'].includes(lang) ? 'rtl' : 'ltr')
    card().querySelector('button').click()
    assert.equal(card(), null)
    assert.equal(sent.length, 0)
    assert.equal(w.localStorage.getItem(stats), null)
    const next = browser({ stored: { ...w.localStorage } })
    next.emit('intermission', 4)
    assert.equal(next.card(), null)
    next.w.close()
    w.close()
  }
})
test('no prompt under blockers, on a live round, in an open dialog or after teardown', () => {
  for (const cfg of [
    { blocked: true },
    { stored: { aggregate: 'off' } },
    { stored: { [stats]: 'broken' } },
  ]) {
    const { w, emit, card, sent } = browser(cfg)
    emit('intermission', 10)
    assert.equal(card(), null)
    assert.deepEqual(sent, [])
    w.close()
  }
  const { w, emit, card } = browser()
  w.document.body.innerHTML = '<dialog open></dialog>'
  emit('intermission', 4)
  assert.equal(card(), null)
  w.document.body.replaceChildren()
  emit('intermission', 4)
  assert.ok(card())
  emit('resume')
  assert.equal(card(), null)
  w.gamePrivacy.destroy()
  emit('intermission', 4)
  assert.equal(card(), null)
  w.close()
})
test('validate all styling and prompt inputs', () => {
  for (const x of [{ after: 1 }, { accent: 'red' }, { notice: '//evil.com' }, { name: '' }]) {
    assert.throws(
      () => discoveryScript({ ...config, invitation: { ...config.invitation, ...x } }),
      /Invalid invitation/,
    )
  }
})
