// Exercise the previous published implementation, not a second import of the candidate.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { JSDOM } from 'jsdom'
import { createAchievements } from '../dist/achievements.js'
import { createGame } from '../dist/index.js'
import { createSaveAdapter, createSaveSlot } from '../dist/saves.js'
import { createToggle } from '../dist/settings.js'
import { he } from '../dist/locales.js'

const { name, version } = JSON.parse(readFileSync('package.json', 'utf8'))
assert.equal(name, '@rutmus/web-games-sdk')
const root = mkdtempSync(join(tmpdir(), 'sdk-previous-'))
function npm(...args) {
  return execFileSync(
    process.env.npm_execpath ? process.execPath : 'npm',
    [...(process.env.npm_execpath ? [process.env.npm_execpath] : []), ...args],
    { cwd: root, encoding: 'utf8', timeout: 120000 },
  )
}
const numeric = (text) => text.split('.').map(Number)
function compare(a, b) {
  const next = numeric(b)
  return numeric(a).reduce((cmp, n, i) => cmp || n - next[i], 0)
}
try {
  writeFileSync(join(root, 'package.json'), '{"private":true}')
  const versions = JSON.parse(npm('view', name, 'versions', '--json'))
  const previous = versions
    .filter((v) => /^\d+\.\d+\.\d+$/.test(v) && compare(v, version) < 0)
    .sort(compare)
    .at(-1)
  assert.ok(previous && compare(previous, '0.6.0') >= 0, 'Missing prior stable SDK with save slots')
  npm(
    'install',
    '--ignore-scripts',
    '--omit=peer',
    '--no-audit',
    '--no-fund',
    '--save-exact',
    name + '@' + previous,
  )
  const base = join(root, 'node_modules', name)
  assert.equal(JSON.parse(readFileSync(join(base, 'package.json'))).version, previous)
  const load = (entry) => import(pathToFileURL(join(base, 'dist', entry + '.js')).href)
  const [old, saves, settings, oldPacks] = await Promise.all(
    ['index', 'saves', 'settings', 'locales'].map(load),
  )
  const { window } = new JSDOM('', { url: 'https://example.org/' })
  globalThis.document = window.document
  const storage = window.localStorage
  const snapshot = () => Object.fromEntries(Object.entries(storage))
  const progress = {
    level: 12,
    score: 361,
    undo: [{ x: 3, y: 5 }],
    awards: ['א', '星'],
    extra: { seen: false },
  }
  const gameOptions = { id: 'upgrade', name: 'Upgrade', storage, viewport: false }
  const oldGame = old.createGame({
    ...gameOptions,
    i18n: { locale: 'auto', persist: true, messages: { he: oldPacks.he } },
  })
  oldGame.init()
  assert.ok(oldGame.i18n.setLocale('he'))
  assert.ok(oldGame.storage.save('progress', progress))
  oldGame.destroy()
  const slot = { key: 'slot', storage, version: 1, valid: (v) => Number.isInteger(v?.score) }
  const writer = saves.createSaveSlot(slot)
  assert.ok(writer.read().commit(progress))
  const oldTab = writer.read()
  const legacy = saves.createSaveAdapter('old:', storage)
  assert.ok(legacy.writeJSON('save', progress))
  const sound = { fallback: true, on: '0', off: '1' }
  assert.ok(settings.createToggle(legacy, 'mute', sound).set(false))
  storage.setItem('no-tracking', 'true')
  storage.setItem('broken', '{')
  const before = snapshot()
  const candidate = createGame({
    ...gameOptions,
    i18n: { locale: 'auto', persist: true, messages: { he } },
  })
  candidate.init()
  assert.equal(candidate.i18n.locale, 'he')
  assert.deepEqual(candidate.storage.load('progress', null), progress)
  const store = createSaveAdapter('old:', storage)
  assert.deepEqual(store.readJSON('save', null), progress)
  const toggle = createToggle(store, 'mute', sound)
  assert.equal(toggle.get(), false)
  assert.equal(createSaveAdapter('', storage).writeJSON('broken', {}), false)
  assert.deepEqual(createSaveSlot(slot).read().data, progress)
  const next = createSaveSlot({
    ...slot,
    version: 2,
    migrate: (p, from) => ({ ...p, from }),
  }).read()
  assert.equal(next.status, 'migrated')
  assert.deepEqual(next.data, { ...progress, from: 1 })
  assert.deepEqual(snapshot(), before, 'Opening a save or settings must not rewrite storage')
  assert.ok(next.commit({ ...next.data, score: 362 }))
  assert.equal(oldTab.commit(progress), false)
  assert.equal(writer.read().status, 'future')
  assert.equal(createSaveSlot({ ...slot, version: 2 }).read().data.score, 362)
  assert.ok(toggle.set(true))
  assert.equal(storage.getItem('old:mute'), '0')
  assert.equal(storage.getItem('no-tracking'), 'true')
  assert.equal(storage.getItem('broken'), '{')
  const options = {
    gameId: 'upgrade',
    storage,
    definitions: [{ id: 'chain', rule: 'max', metric: 'combo', tiers: [2, 4, 8] }],
  }
  const priorEngine = JSON.parse(readFileSync(join(base, 'package.json'))).exports['./achievements']
    ? (await load('achievements')).createAchievements
    : createAchievements
  const earned = priorEngine(options)
  earned.startRun().report('combo', 5)
  earned.pin('chain')
  const after = createAchievements(options)
  assert.equal(after.getProgress('chain').tier, 2)
  assert.equal(after.getProgress('chain').pinned, true)
  assert.equal(after.getProgress('chain').featured, false)
  after.feature('chain')
  assert.equal(createAchievements(options).getProgress('chain').featured, true)
  assert.equal(after.startRun().report('combo', 5).length, 0)
  assert.equal(after.getProgress('chain').nextTarget, 8)
  assert.equal(candidate.storage.load('progress', null).score, 361)
  candidate.destroy()
  window.close()
  console.log(
    'Upgrade passed:',
    previous,
    'to',
    version,
    'including progress, language, mute, migration and stale tabs',
  )
} finally {
  rmSync(root, { recursive: true, force: true })
}
