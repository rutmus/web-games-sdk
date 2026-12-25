import { test } from 'node:test'
import assert from 'node:assert/strict'
import { setImmediate as flush } from 'node:timers/promises'
import { JSDOM } from 'jsdom'
import { readFileSync, writeFileSync, mkdtempSync, mkdirSync, rmSync, symlinkSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'
import { buildGame } from '../dist/build.js'
import { privacyScript } from '../dist/privacy.js'
import { createGameEvents, createMetrics } from '../dist/index.js'

const origin = 'https://orbit.example'
const privacy = {
  origins: [origin],
  countUrl: origin + '/count',
  legacyKey: 'old',
  countKey: 'counts',
}
const config = {
  name: 'Orbit',
  id: 'orbit',
  icon: '/a.png',
  icon512: '/b.png',
  seo: { url: origin + '/', description: 'Collect stars.' },
  measurement: {
    token: 'phc_' + 'demo',
    project: 'demo',
    support: { attribute: 'data-support', destination: 'help' },
    paths: ['/en'],
  },
  privacy,
  lifecycle: true,
}
const stats = 'game.stats.orbit.v1'
const prior = JSON.stringify({ id: 'existing', until: Date.now() + 60000 })
function open(t, { url = origin, stored = {}, signals = {}, defaults = false, fail = false } = {}) {
  const { window: w } = new JSDOM(
    '<button data-open-privacy></button><button data-support></button>',
    { url: url + '?room=PRIVATE', runScripts: 'outside-only', pretendToBeVisual: true },
  )
  t.after(() => w.close())
  const sent = []
  w.fetch = async (path, init) => {
    assert.equal(init.credentials, 'omit')
    assert.equal(init.referrerPolicy, 'no-referrer')
    sent.push(JSON.parse(init.body))
  }
  for (const [key, value] of Object.entries(stored)) w.localStorage.setItem(key, value)
  if (fail)
    Object.defineProperty(w, 'localStorage', {
      get() {
        throw Error('blocked')
      },
    })
  for (const [key, value] of Object.entries(signals))
    Object.defineProperty(w.navigator, key, { value })
  w.HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
  const { files } = buildGame({ ...config, privacy: { ...privacy, countsByDefault: defaults } })
  for (const name of ['game-privacy', 'game-discovery', 'game-lifecycle'])
    w.eval(files[name + '.js'])
  const emit = (name, target = w) => target.dispatchEvent(new w.Event(name))
  return { w, sent, emit, gate: w.gamePrivacy }
}
test('separate choices, allowlisted events, stripped links and revocation', async (t) => {
  const { w, sent, gate, emit } = open(t, { url: origin + '/en' })
  const play = () => emit('game:start')
  play()
  assert.equal(w.localStorage.length, 0)
  assert.equal(sent.length, 0)
  w.document.querySelector('button').click()
  await flush()
  const [master, detail] = w.document.querySelectorAll('input')
  master.click()
  play()
  assert.deepEqual(sent, [{ game: 'orbit', action: 'game_start' }])
  assert.equal(w.localStorage.getItem(stats), null)
  detail.click()
  play()
  play()
  w.document.querySelector('[data-support]').click()
  assert.deepEqual(sent.map((x) => x.event).filter(Boolean), [
    '$pageview',
    'game_started',
    'support_click',
  ])
  assert.equal(sent.at(-1).properties.destination, 'help')
  assert.equal(sent.at(-1).properties.$pathname, '/')
  assert.doesNotMatch(JSON.stringify(sent), /PRIVATE|\/en/)
  master.click()
  assert.equal(w.localStorage.getItem(stats), null)
  play()
  master.click()
  assert.equal(detail.checked, false)
  assert.equal(sent.length, 6)
  gate.destroy()
  gate.destroy()
  play()
  assert.equal(sent.length, 6)
  assert.equal(w.document.querySelector('dialog'), null)
})
test('old choices, storage failures, DNT, GPC and previews fail closed', (t) => {
  for (const opts of [
    { stored: { counts: 'off' } },
    { stored: { old: JSON.stringify({ allow: false, until: Date.now() + 60000 }) } },
    { stored: { [stats]: 'false' } },
    { stored: { [stats]: '{' } },
    { signals: { doNotTrack: 'yes' } },
    { signals: { doNotTrack: '1' } },
    { signals: { globalPrivacyControl: true } },
    { fail: true },
    { url: 'https://preview.example' },
  ]) {
    const { sent, emit, gate } = open(t, {
      defaults: true,
      ...opts,
      stored: { [stats]: prior, ...opts.stored },
    })
    emit('game:start')
    assert.equal(gate.enabled(), false)
    assert.deepEqual(sent, [])
  }
})
test('returning browsers obey cross-tab changes, even before a storage event', (t) => {
  const { w, gate, sent, emit } = open(t, { stored: { counts: 'on', [stats]: prior } })
  assert.equal(sent.length, 1)
  assert.equal(sent[0].properties.returning_browser, true)
  w.localStorage.setItem('counts', 'off')
  emit('game:start')
  w.dispatchEvent(new w.StorageEvent('storage', { key: 'counts' }))
  gate.change(true)
  assert.equal(w.localStorage.getItem(stats), null)
  assert.equal(sent.length, 1)
})
test('a denied write disables both sinks for the visit', (t) => {
  const { w, gate, sent, emit } = open(t, { stored: { counts: 'on', [stats]: prior } })
  w.Storage.prototype.setItem = () => {
    throw Error('quota')
  }
  gate.change(false)
  emit('game:start')
  assert.equal(sent.length, 1)
  assert.equal(gate.enabled(), false)
})
test('page hide, freeze, network status, restoration and disposal', (t) => {
  const { w, emit } = open(t)
  const log = []
  w.addEventListener('game:lifecycle', (e) => log.push([e.detail.paused, e.detail.online]))
  emit('pagehide')
  emit('pagehide')
  emit('freeze', w.document)
  emit('offline')
  emit('offline')
  emit('resume', w.document)
  emit('online')
  emit('pageshow')
  w.gameLifecycle.destroy()
  emit('pagehide')
  assert.deepEqual(log, [
    [true, true],
    [true, false],
    [true, true],
    [false, true],
  ])
})
test('game transitions are explicit, consent gated, and duplicate calls are quiet', async () => {
  const sent = []
  const metrics = createMetrics((m) => {
    sent.push(m)
  })
  const events = createGameEvents(metrics)
  assert.equal(await events.start(), false)
  await events.end()
  metrics.consent(true)
  await events.start()
  await events.start()
  await events.pause()
  await events.pause()
  await events.resume()
  await events.end('bad input')
  await events.end('win')
  await events.end()
  assert.deepEqual(
    sent.map((m) => m.event),
    ['game_started', 'game_paused', 'game_resumed', 'game_ended'],
  )
  assert.equal(sent.at(-1).properties.result, 'win')
  assert.equal(events.getState(), 'idle')
})
test('framework page output, static navigation, validation and script order', () => {
  const nav = { catalog: origin + '/?one=1&two=2', support: origin + '/support' }
  const c = { ...config, navigation: nav }
  const { files } = buildGame({ ...c, render: 'framework' }, '<html/>')
  const page = JSON.parse(files['game-page.json'])
  assert.equal(page.links.support, origin + '/support?from=orbit')
  assert.doesNotMatch(files['game-page.json'], /phc_|countUrl/)
  assert.equal(files['index.html'], undefined)
  const html =
    '<html><head></head><body><a data-sdk-catalog href=""></a><a data-sdk-support href=""></a></body></html>'
  const index = buildGame(c, html).files['index.html']
  assert.ok(index.indexOf('game-privacy.js') < index.indexOf('game-discovery.js'))
  assert.match(index, /one=1&amp;two=2/)
  assert.equal(buildGame(c, index).files['index.html'], index)
  assert.throws(() => buildGame(c, '<head></head>'))
  assert.throws(() =>
    buildGame({
      ...c,
      privacy: { ...privacy, id: 'other' },
      measurement: { ...config.measurement, id: 'orbit' },
    }),
  )
  for (const invalid of [
    { origins: [] },
    { origins: ['http://localhost'] },
    { countUrl: origin + '/?q=x' },
    { countKey: stats },
  ])
    assert.throws(() => privacyScript({ ...privacy, id: 'orbit', ...invalid }))
})
test('audit reads source and receipts without running game code or exposing config', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'sdk-audit-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const out = join(dir, 'public')
  mkdirSync(out)
  const file = join(dir, 'game.json')
  writeFileSync(file, JSON.stringify(config))
  writeFileSync(
    join(out, 'index.html'),
    '<html><head><script src="/game-viewport.js"></script><script src="/install-game.js"></script></head><body></body></html>',
  )
  writeFileSync(join(dir, 'app.js'), 'throw Error("do not execute")')
  symlinkSync(dir, join(dir, 'app'))
  const cli = (...args) =>
    spawnSync(process.execPath, ['scripts/cli.mjs', ...args], { encoding: 'utf8' })
  const build = cli('build', file, out)
  assert.equal(build.status, 0, build.stderr)
  assert.equal(cli(file, out, '--check').status, 0)
  const run = () => cli('audit', dir, '--json', '--strict')
  const current = run()
  assert.equal(current.status, 0, current.stdout + current.stderr)
  const [row] = JSON.parse(current.stdout)
  assert.equal(row.privacy, 'wired')
  assert.doesNotMatch(current.stdout, /phc_|orbit\.example/)
  writeFileSync(join(out, 'game-privacy.js'), 'changed')
  const broken = run()
  assert.equal(broken.status, 1)
  assert.match(broken.stdout, /modified game-privacy/)
  assert.equal(readFileSync(join(out, 'game-privacy.js'), 'utf8'), 'changed')
})

test('fragment install links preserve state, ignore unrelated hashes and detach on disposal', async (t) => {
  const { window: w } = new JSDOM('<button data-install-game></button>', {
    url: origin + '/en?keep=1#install',
    runScripts: 'outside-only',
  })
  t.after(() => w.close())
  w.matchMedia = () => ({ matches: false })
  w.history.replaceState({ page: 1 }, '', w.location.href)
  let dialog,
    sent = 0
  w.HTMLDialogElement.prototype.showModal = function () {
    this.open = true
    dialog = this
    sent++
  }
  w.HTMLDialogElement.prototype.close = function () {
    this.open = false
  }
  w.eval(
    readFileSync('dist/install.global.js', 'utf8') + '\nwindow.mount=GameModule.mountInstaller',
  )
  await flush()
  const options = { name: 'Orbit', icon: '/a.png', installHash: true }
  w.mount(options).destroy()
  const active = w.mount(options)
  await flush()
  assert.equal(sent, 1)
  assert.equal(w.location.href, origin + '/en?keep=1')
  assert.equal(w.history.state.page, 1)
  for (const hash of ['#other', '#install']) {
    dialog.close()
    w.history.replaceState({}, '', hash)
    w.dispatchEvent(new w.Event('hashchange'))
  }
  assert.equal(sent, 2)
  active.destroy()
  w.history.replaceState({}, '', '#install')
  w.dispatchEvent(new w.Event('hashchange'))
  assert.equal(w.location.hash, '#install')
})
