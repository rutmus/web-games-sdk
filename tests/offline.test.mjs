import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runInNewContext } from 'node:vm'
import { mkdtemp, writeFile, rm, symlink } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { buildOffline } from '../scripts/offline.mjs'
import { buildGame } from '../dist/build.js'
import { mountOffline } from '../dist/offline.js'
import { JSDOM } from 'jsdom'

const game = {
  name: 'Lake',
  icon: '/icon.png',
  icon512: '/big.png',
  seo: false,
  id: 'lake',
  offline: {
    enabled: true,
    assets: ['.'],
    pages: { '/': 'index.html', '/stage': 'stage.html', '/?practice=1&play=1': 'stage.html' },
    revisions: ['v'],
    modes: { solo: 'offline', pvp: 'online' },
  },
}
function setup({ worker, packs }, stores) {
  const listeners = {},
    origin = 'https://lake.invalid',
    notices = []
  let down = false,
    failed = false,
    downloads = 0
  const self = {
    location: { origin },
    clients: {
      claim() {},
      async matchAll() {
        return [{ postMessage: (message) => notices.push(message) }]
      },
    },
    addEventListener(type, f) {
      listeners[type] = f
    },
  }
  const caches = {
    keys: async () => [...stores.keys()],
    delete: (key) => stores.delete(key),
    async open(key) {
      if (!stores.has(key)) stores.set(key, new Map())
      const data = stores.get(key)
      return {
        keys: async () => [...data.keys()].map((url) => ({ url })),
        match: async (path) => data.get(path)?.clone(),
        put: async (path, res) => data.set(path, res.clone()),
      }
    },
  }
  runInNewContext(worker, {
    self,
    caches,
    crypto,
    URL,
    Response,
    AbortSignal,
    fetch: async (arg, options) => {
      if (down) throw Error('offline')
      if (typeof arg === 'string') {
        downloads++
        assert.equal(options.credentials, 'omit')
        assert.equal(options.redirect, 'error')
        return new Response(failed ? 'invalid' : packs.get(new URL(arg).pathname.slice(1)))
      }
      return new Response('live', { status: 403 })
    },
  })
  const fire = (type, fields = {}) => {
    let result
    listeners[type]({ ...fields, waitUntil: (r) => (result = r), respondWith: (r) => (result = r) })
    return result
  }
  return {
    fire,
    notices,
    fail() {
      failed = true
    },
    disconnect() {
      down = true
    },
    downloads: () => downloads,
    request(path, mode = 'navigate', method = 'GET', headers = {}) {
      return fire('fetch', {
        request: { url: new URL(path, origin).href, mode, method, headers: new Headers(headers) },
      })
    },
  }
}
test('cold launch, unseen routes, atomic upgrades, range reads, exclusions, repair and cache ownership', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'sdk-packs-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const write = (p, body) => writeFile(join(dir, p), body)
  await write('index.html', 'menu')
  await write('stage.html', 'level')
  await write('art.png', Buffer.alloc(530000, 1))
  await write('move.js', 'go()')
  await write('sound.wav', '123456')
  const stores = new Map([['foreign', new Map()]])
  const plan = await buildOffline(game, dir)
  const one = setup(plan, stores)
  await one.fire('install')
  await one.fire('activate')
  assert.equal(one.notices.at(-1).status, 'ready')
  assert.equal((await one.request('/')).status, 403)
  one.disconnect()
  assert.equal(await (await one.request('/')).text(), 'menu')
  assert.equal(await (await one.request('/stage')).text(), 'level')
  assert.equal(await (await one.request('/?practice=1&play=1')).text(), 'level')
  assert.equal(await (await one.request('/move.js?v=2', 'cors')).text(), 'go()')
  const audio = await one.request('/sound.wav', 'cors', 'GET', { Range: 'bytes=1-3' })
  assert.equal(audio.status, 206)
  assert.equal(await audio.text(), '234')
  for (const path of [
    '/?invite=1',
    '/api/play',
    '/move.js?token=a',
    'https://other.invalid/',
    '/auth',
    '/offline-sw.js',
  ]) {
    assert.equal(one.request(path), undefined)
    assert.equal(one.request(path, 'cors'), undefined)
  }
  assert.equal(one.request('/', 'navigate', 'POST'), undefined)
  assert.equal(one.request('/', 'navigate', 'GET', { authorization: 'test' }), undefined)
  await write('index.html', 'new')
  const second = await buildOffline(game, dir)
  const broken = setup(second, stores)
  broken.fail()
  await assert.rejects(broken.fire('install'), /unavailable/)
  assert.equal(stores.size, 2)
  assert.equal(await (await one.request('/')).text(), 'menu')
  const two = setup(second, stores)
  await two.fire('install')
  assert.ok(two.downloads() < one.downloads())
  assert.equal(stores.size, 3)
  await two.fire('activate')
  assert.equal(stores.size, 2)
  assert.ok(stores.has('foreign'))
  const cache = [...stores.values()].at(-1)
  cache.clear()
  await two.fire('message', { data: { type: 'game:offline:check' } })
  assert.equal(cache.size, second.packs.size)
  two.disconnect()
  assert.equal(await (await two.request('/')).text(), 'new')
  await symlink(join(dir, 'index.html'), join(dir, 'link.js'))
  await assert.rejects(buildOffline(game, dir), /symlink/)
  await assert.rejects(
    buildOffline({ ...game, offline: { enabled: true, assets: ['../'] } }, dir),
    /relative/,
  )
})
test('opt-in generates the observer and worker only for eligible games', () => {
  const plan = buildGame(game)
  assert.match(plan.files['game-sw.js'], /offline-sw/)
  const dom = new JSDOM('<body/>', { runScripts: 'outside-only' })
  dom.window.eval(plan.files['game-offline.js'])
  const api = dom.window.gameOffline
  assert.equal(api.isReady(), false)
  api.reportOnline(false)
  assert.equal(api.canPlay('pvp'), false)
  api.destroy()
  dom.window.close()
  assert.equal(typeof mountOffline, 'function')
})
