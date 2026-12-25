import assert from 'node:assert/strict'
import test from 'node:test'
import { JSDOM } from 'jsdom'
import {
  createAchievements as create,
  mountAchievements,
  achievementLabels,
} from '../dist/achievements.js'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
const make = () =>
  new JSDOM(
    '<html lang="en"><body><button></button><aside></aside><output></output></body></html>',
    { url: 'https://example.org' },
  )
const metric = (id, rule = 'max', tiers = [2, 3, 5]) => ({ id, metric: id, rule, tiers })
const opts = (storage) => ({
  gameId: 'test',
  storage,
  defaultPin: 'chain',
  definitions: [
    { ...metric('chain'), rewards: ['red', null, 'blue'] },
    metric('time', 'min', [50, 30, 20]),
    metric('score', 'cumulative'),
    metric('wins', 'streak'),
    metric('shots', 'count'),
    metric('items', 'unique'),
    metric('done', 'boolean', [1]),
  ],
})
test('progress advances through every tier, keeps rewards and survives rebalancing', () => {
  const { localStorage: s } = make().window,
    options = opts(s)
  const a = create(options),
    events = []
  assert.equal(s.length, 0)
  const off = a.onUnlock((e) => events.push(e))
  const r = a.startRun('one')
  r.report('chain', 5)
  assert.deepEqual(
    events.map((e) => e.tier),
    [1, 2, 3],
  )
  r.report('chain', 0)
  assert.equal(a.getProgress('chain').personalBest, 5)
  assert.equal(a.getProgress('chain').currentRun, 0)
  assert.deepEqual(a.getProgress('chain').rewards, ['red', 'blue'])
  r.report('time', 26)
  r.report('time', 44)
  assert.equal(a.getProgress('time').nextTarget, 20)
  a.pin('time')
  assert.equal(r.finish().length, 5)
  assert.deepEqual(r.finish(), [])
  assert.deepEqual(r.report('time', 1), [])
  off()
  options.definitions[0].tiers = [3, 5, 9, 12]
  const reopened = create(options)
  assert.equal(reopened.getProgress('chain').nextTarget, 12)
  assert.equal(reopened.getProgress('time').pinned, true)
  assert.equal(reopened.startRun('one').accepted, false)
  assert.equal(reopened.startRun('two').report('chain', 11).length, 0)
})
test('run totals use high water, counters deduplicate, streaks reset and different games stay separate', () => {
  const s = make().window.localStorage,
    options = opts(s),
    a = create(options)
  a.seedBest('chain', 3)
  assert.deepEqual(a.getRecentlyUnlocked(), [])
  const r = a.startRun()
  for (const n of [1, 2, 2, 1, 3]) r.report('score', n)
  r.report('shots', true, 'event')
  r.report('shots', true, 'event')
  for (const k of ['cat', 'dog', 'cat']) r.report('items', k)
  for (const v of [true, true, false, true]) r.report('wins', v)
  assert.equal(a.getProgress('wins').currentRun, 1)
  assert.equal(a.getProgress('wins').personalBest, 2)
  assert.equal(a.getProgress('score').personalBest, 3)
  assert.equal(a.getProgress('shots').personalBest, 1)
  assert.equal(a.getProgress('items').personalBest, 2)
  assert.equal(r.report('done').length, 1)
  assert.deepEqual(r.report('done'), [])
  const next = a.startRun()
  r.report('score', 100)
  next.report('score', 2)
  assert.equal(a.getProgress('score').personalBest, 5)
  assert.equal(a.getProgress('chain').currentRun, 0)
  assert.equal(create({ ...options, gameId: 'other' }).getProgress('score').personalBest, null)
})
test('re-read stale tabs, preserve invalid data, continue without local storage', () => {
  const s = make().window.localStorage
  const a = create(opts(s)),
    b = create(opts(s))
  a.seedBest('chain', 25)
  b.seedBest('chain', 9)
  assert.equal(b.getProgress('chain').personalBest, 25)
  b.pin(null)
  a.refresh()
  assert.equal(a.getProgress('chain').pinned, false)
  for (const x of ['{', '{"version":2}', '{"version":1,"data":{}}']) {
    s.setItem('test:achievements', x)
    const c = create(opts(s))
    c.startRun().report('chain', 4)
    assert.equal(c.isPersistent(), false)
    assert.equal(s.getItem('test:achievements'), x)
  }
  const d = create(
    opts({
      getItem: () => null,
      setItem: () => {
        throw Error('Quota')
      },
    }),
  )
  d.seedBest('chain', 3)
  assert.equal(d.isPersistent(), false)
  assert.equal(d.getProgress('chain').tier, 2)
})
test('invalid definitions and samples rejected', () => {
  for (const definitions of [
    [],
    [metric('x'), metric('x')],
    [metric('x', 'min')],
    [metric('x', 'max', [1, 1])],
    [metric('x', 'boolean')],
    [metric('x', 'streak', [1.5])],
  ]) {
    assert.throws(() => create({ gameId: 'test', definitions }))
  }
  const a = create(opts(make().window.localStorage)),
    r = a.startRun()
  for (const pair of [
    ['unknown', 3],
    ['time', Infinity],
    ['chain', -1],
    ['items', null],
    ['wins', 1],
  ])
    assert.throws(() => r.report(...pair))
  assert.throws(() => a.seedBest('score', 42))
  assert.throws(() => a.pin('none'))
})
test('optional browser gallery, live language switching, individual unlock queue and cleanup', async () => {
  const { window: w } = make()
  const doc = w.document
  const { GameAchievements: sdk } = runInNewContext(
    readFileSync('dist/achievements.global.js', 'utf8') + ';({GameAchievements})',
    { document: doc, MutationObserver: w.MutationObserver, setTimeout, clearTimeout },
  )
  const a = sdk.createAchievements(opts(w.localStorage))
  const launcher = doc.querySelector('button'),
    tracker = doc.querySelector('aside'),
    notification = doc.querySelector('output')
  const ui = sdk.mountAchievements({
    achievements: a,
    launcher,
    tracker,
    notification,
    describe: (id) => ({ name: id, description: '<em>Safe</em>', image: 'art.png' }),
    duration: 12,
  })
  ui.dialog.showModal = () => ui.dialog.setAttribute('open', '')
  ui.dialog.close = () => ui.dialog.removeAttribute('open')
  launcher.click()
  assert.equal(doc.querySelectorAll('.wg-item').length, 7)
  assert.equal(doc.querySelector('.wg-item em'), null)
  doc.querySelector('[data-id=time] button').click()
  assert.equal(a.getProgress('time').pinned, true)
  for (const lang of 'en he ar es pt fr de it ru ja ko zh'.split(' ')) {
    doc.documentElement.lang = lang
    await new Promise((f) => setTimeout(f, 0))
    const l = achievementLabels(lang)
    assert.equal(doc.querySelector('.wg-title').textContent, l.title)
    assert.equal(ui.dialog.dir, ['he', 'ar'].includes(lang) ? 'rtl' : 'ltr')
    assert.equal(l.ranks.length, 6)
  }
  ui.close()
  a.startRun().report('chain', 5)
  assert.match(notification.textContent, /青铜/)
  await new Promise((f) => setTimeout(f, 65))
  assert.ok(notification.hidden)
  const button = doc.createElement('button')
  doc.body.append(button)
  ui.recap(button)
  doc.documentElement.lang = 'he'
  await new Promise((f) => setTimeout(f, 0))
  assert.equal(button.dir, 'rtl')
  assert.ok(button.textContent.includes(achievementLabels('he').ranks[2]))
  button.click()
  assert.ok(ui.dialog.open)
  ui.destroy()
  assert.equal(doc.querySelector('dialog'), null)
  w.close()
})
test('one save and update per action, invalid batches have no partial effect', () => {
  const data = new Map()
  let writes = 0,
    updates = 0
  const a = create(
    opts({
      getItem: (k) => data.get(k) ?? null,
      setItem: (k, v) => {
        data.set(k, v)
        writes++
      },
    }),
  )
  const r = a.startRun()
  a.subscribe(() => updates++)
  assert.throws(() =>
    r.reportMany([
      ['chain', 2],
      ['time', NaN],
    ]),
  )
  assert.equal(a.getProgress('chain').tier, 0)
  const awards = r.reportMany([
    ['chain', 3],
    ['items', 'red'],
    ['items', 'blue'],
    ['shots', true, '1'],
    ['shots', true, '1'],
  ])
  assert.equal(awards.length, 3)
  assert.equal(a.getProgress('shots').personalBest, 1)
  assert.equal(writes, 1)
  assert.equal(updates, 1)
})

test('wearing an earned badge is independent of the tracked goal, persists and upgrades in place', () => {
  const s = make().window.localStorage
  const store = create(opts(s))
  const r = store.startRun()
  assert.throws(() => store.feature('chain'), /Earn/)
  assert.throws(() => store.feature('invalid'))
  r.report('shots')
  r.report('shots')
  store.feature('shots')
  assert.equal(store.getProgress('shots').featured, true)
  assert.equal(store.getProgress('chain').pinned, true)
  const other = create(opts(s))
  assert.equal(other.getProgress('shots').featured, true)
  other.startRun().report('shots')
  store.refresh()
  assert.equal(store.getProgress('shots').tier, 2)
  assert.equal(store.getProgress('shots').featured, true)
  r.report('chain', 3)
  store.feature('chain')
  assert.equal(store.getProgress('shots').featured, false)
  assert.equal(store.getProgress('chain').featured, true)
  store.feature(null)
  assert.equal(
    create(opts(s))
      .getAll()
      .some((x) => x.featured),
    false,
  )
})
test('collectible gallery previews all targets, keeps previews separate from unlocks and crowns the final tier', async () => {
  const { window: w } = make()
  const doc = w.document
  const { GameAchievements: sdk } = runInNewContext(
    readFileSync('dist/achievements.global.js', 'utf8') + ';({GameAchievements})',
    { document: doc, MutationObserver: w.MutationObserver, setTimeout, clearTimeout },
  )
  const a = sdk.createAchievements({
    ...opts(w.localStorage),
    definitions: [
      metric('chain', 'max', [2, 3, 5, 8, 12, 20]),
      metric('speed', 'min', [30, 20, 10]),
    ],
  })
  const launcher = doc.querySelector('button')
  const showcase = doc.createElement('i')
  launcher.append(showcase)
  const tracker = doc.querySelector('aside'),
    notification = doc.querySelector('output')
  const ui = sdk.mountAchievements({
    achievements: a,
    launcher,
    tracker,
    notification,
    badges: { shape: 'crystal', showcase },
    describe: (id) => ({ name: id, description: 'Play', image: id + '.png' }),
  })
  const q = (selector) => ui.dialog.querySelector(selector)
  ui.dialog.showModal = () => ui.dialog.setAttribute('open', '')
  ui.dialog.close = () => ui.dialog.removeAttribute('open')
  ui.open()
  assert.equal(q('.wg-emblem .wg-badge').dataset.level, '0')
  assert.equal(q('.wg-wear'), null)
  assert.equal(q('.wg-step'), null)
  assert.equal(q('.wg-explore .wg-badge').dataset.level, '1')
  assert.equal(showcase.hidden, true)
  q('.wg-intro').click()
  const steps = Array.from(ui.dialog.querySelectorAll('.wg-step'))
  assert.equal(steps.length, 6)
  assert.equal(
    new Set(steps.map((x) => x.querySelector('.wg-badge').style.backgroundImage)).size,
    6,
  )
  assert.deepEqual(
    steps.map((x) => x.querySelector('.wg-threshold').textContent),
    ['2', '3', '5', '8', '12', '20'],
  )
  assert.equal(a.getRecentlyUnlocked().length, 0)
  assert.equal(w.localStorage.length, 0)
  const run = a.startRun()
  run.report('chain', 2)
  assert.equal(q('.wg-emblem .wg-badge').dataset.level, '1')
  assert.equal(notification.querySelector('.wg-badge').dataset.level, '1')
  q('.wg-wear').click()
  assert.equal(showcase.firstChild.dataset.level, '1')
  q('[data-id=speed] .wg-pin').click()
  assert.equal(tracker.querySelector('.wg-name').textContent, 'speed')
  run.report('chain', 22)
  assert.equal(showcase.firstChild.dataset.level, '6')
  assert.equal(q('.wg-emblem .wg-badge').dataset.level, '6')
  assert.equal(q('[data-id=chain] .wg-pin'), null)
  assert.equal(q('[data-id=chain] .wg-meter'), null)
  assert.equal(ui.dialog.querySelectorAll('.wg-step[data-state=earned]').length, 6)
  assert.match(q('.wg-count').textContent, /1 \/ 2/)
  for (const code of 'en he ar es pt fr de it ru ja ko zh'.split(' ')) {
    doc.documentElement.lang = code
    await new Promise((f) => setTimeout(f, 0))
    const words = sdk.badgeLabels(code)
    assert.equal(
      Object.values(words).every((x) => !!x),
      true,
    )
    assert.ok(q('.wg-hint').textContent.includes(words.hint))
    assert.ok(q('.wg-wear').textContent.includes(words.wearing))
    assert.ok(q('.wg-prize').textContent.includes(words.stages))
    assert.equal(ui.dialog.dir, ['ar', 'he'].includes(code) ? 'rtl' : 'ltr')
  }
  q('.wg-wear').click()
  assert.equal(showcase.hidden, true)
  assert.equal(showcase.childElementCount, 0)
  assert.equal(a.getProgress('speed').pinned, true)
  ui.destroy()
  w.close()
})
