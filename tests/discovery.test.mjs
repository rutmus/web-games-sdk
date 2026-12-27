import { test } from 'node:test'
import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import { discoveryScript } from '../dist/discovery.js'
test('opt-in only, no room or referrer paths, only one first play, revocation, GPC and returning browser', () => {
  const sent = []
  const config = { id: 'orbit', url: 'https://orbit.example/', token: 'phc_' + 'example' }
  const make = ({ blocked = false, prior = null } = {}) => {
    const { window: w } = new JSDOM('<input type="checkbox" data-game-stats>', {
      url: config.url + '?room=SECRET',
      referrer: 'https://www.google.com/s?q=SECRET',
      runScripts: 'outside-only',
    })
    w.fetch = (url, init) => {
      sent.push(JSON.parse(init.body))
      return Promise.resolve()
    }
    if (prior) w.localStorage.setItem('game.stats.orbit.v1', prior)
    w.navigator.globalPrivacyControl = blocked
    w.eval(discoveryScript(config))
    return w
  }
  const w = make(),
    box = w.document.querySelector('input')
  const start = () => w.dispatchEvent(new w.Event('game:start'))
  start()
  assert.equal(w.localStorage.length, 0)
  assert.equal(sent.length, 0)
  box.click()
  start()
  start()
  assert.deepEqual(
    sent.map((e) => e.event),
    ['$pageview', 'game_started'],
  )
  assert.equal(sent[0].properties.$referring_domain, 'www.google.com')
  assert.ok(!JSON.stringify(sent).includes('SECRET'))
  const prior = w.localStorage.getItem('game.stats.orbit.v1')
  box.click()
  start()
  assert.equal(w.localStorage.length, 0)
  make({ blocked: true, prior }).close()
  assert.equal(sent.length, 2)
  make({ prior }).close()
  assert.equal(sent[2].properties.returning_browser, true)
  w.close()
})

test('milestones require explicit consent and drop arbitrary payloads', () => {
  const config = {
    id: 'orbit',
    url: 'https://orbit.example/',
    token: 'phc_' + 'test',
    milestones: { names: ['cup_started'], fields: { game_stage: ['first', 'last'] } },
  }
  const { window: w } = new JSDOM('<input type="checkbox" data-game-stats>', {
    url: config.url,
    runScripts: 'outside-only',
  })
  const sent = []
  w.fetch = (_, init) => {
    sent.push(JSON.parse(init.body))
    return Promise.resolve()
  }
  w.eval(discoveryScript(config))
  const emit = (name = 'cup_started', game_stage = 'first') =>
    w.dispatchEvent(
      new w.CustomEvent('game:milestone', { detail: { name, game_stage, secret: 'SECRET' } }),
    )
  emit()
  assert.equal(sent.length, 0)
  w.document.querySelector('input').click()
  emit('SECRET')
  emit()
  emit('cup_started', 'SECRET')
  assert.equal(sent.length, 3)
  assert.equal(sent[1].properties.game_stage, 'first')
  assert(!JSON.stringify(sent).includes('SECRET'))
  w.navigator.globalPrivacyControl = true
  emit()
  assert.equal(sent.length, 3)
  w.close()
  for (const milestones of [
    { names: ['bad event'], fields: {} },
    { names: ['good'], fields: { site: ['x'] } },
    { names: ['good'], fields: { game_stage: ['?'] } },
  ])
    assert.throws(() => discoveryScript({ ...config, milestones }))
})
