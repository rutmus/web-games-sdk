import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { runInNewContext } from 'node:vm'
import { manifest, serviceWorker } from '../dist/pwa.js'
const config = {
  id: 'example',
  seo: { url: 'https://sky.example/', description: 'Catch falling stars.' },
  name: '<i>Sky</i>',
  icon: '/a.png',
  icon512: '/b.png',
  feedback: true,
}
test('manifest and worker validate paths and escape names', () => {
  assert.equal(manifest(config).icons[1].src, '/b.png')
  assert.throws(() => manifest({ ...config, icon: '//another.test/icon' }))
  assert.throws(() => manifest({ ...config, start: '/../bad' }))
  assert.throws(() => serviceWorker({ ...config, panel: 'url(bad)' }))
  assert.doesNotMatch(serviceWorker(config), /<i>Sky/)
})
test('fetch interception is limited to the launch page and icon', async () => {
  const events = {}
  const origin = 'https://example.test'
  runInNewContext(serviceWorker(config), {
    URL,
    Response,
    self: { location: { origin }, addEventListener: (type, fn) => (events[type] = fn) },
    fetch: async () => {
      throw Error('offline')
    },
  })
  function dispatch(path, method = 'GET', mode = 'navigate') {
    let response
    events.fetch({
      request: { url: new URL(path, origin).href, method, mode },
      respondWith: (p) => {
        response = p
      },
    })
    return response
  }
  for (const path of [
    '/api/status',
    '/save',
    '/room',
    'https://external.test/',
    '/game.js',
    '/a.png?t=1',
  ])
    assert.equal(dispatch(path), undefined)
  assert.equal(dispatch('/', 'POST'), undefined)
  assert.equal(dispatch('/', 'GET', 'cors'), undefined)
  const res = await dispatch('/?invite=abc')
  assert.equal(res.headers.get('Cache-Control'), 'no-store')
  assert.match(await res.text(), /Reconnect/)
})
test('CLI checks reproducible assets and refuses unexpected edits', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'game-sdk-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const file = join(dir, 'game.json')
  const run = (...args) =>
    spawnSync(process.execPath, ['scripts/cli.mjs', file, dir, ...args], { encoding: 'utf8' })
  writeFileSync(file, JSON.stringify({ ...config, secret: 'not-for-export' }))
  assert.equal(run().status, 0)
  const receipt = JSON.parse(readFileSync(join(dir, 'web-games-sdk.json')))
  for (const name of Object.keys(receipt.sha256)) {
    assert.ok(!readFileSync(join(dir, name), 'utf8').includes('not-for-export'))
  }
  assert.equal(run('--check').status, 0)
  writeFileSync(join(dir, 'install-game.js'), 'user edit')
  assert.notEqual(run('--check').status, 0)
  assert.notEqual(run().status, 0)
  assert.equal(readFileSync(join(dir, 'install-game.js'), 'utf8'), 'user edit')
  assert.equal(run('--replace').status, 0)
})
