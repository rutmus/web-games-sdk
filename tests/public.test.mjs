import { runInContext } from 'node:vm'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, rmSync, mkdtempSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { JSDOM } from 'jsdom'
import { createGame, roomClient, submitTo } from '../dist/index.js'
import { discoveryScript } from '../dist/discovery.js'
import { posthog } from '../dist/posthog.js'
import { verifyText } from '../scripts/check-public.mjs'

test('different games can share a storage backend without sharing saves or destinations', () => {
  const data = new Map()
  const storage = {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => data.set(k, v),
    removeItem: (k) => data.delete(k),
  }
  const a = createGame({
    id: 'alpha',
    name: 'Alpha',
    storage,
    supportUrl: 'https://studio.example/help?lang=fr',
    catalogUrl: 'https://studio.example/play',
  })
  const b = createGame({ id: 'beta', name: 'Beta', storage })
  assert.equal(data.size, 0)
  assert.equal(a.support.href, 'https://studio.example/help?lang=fr&from=alpha')
  assert.equal(a.catalog.href, 'https://studio.example/play')
  assert.equal(b.catalog.href, undefined)
  assert.equal(b.support.href, undefined)
  a.storage.save('high', 42)
  assert.equal(b.storage.load('high', 0), 0)
  b.storage.save('high', 10)
  assert.equal(a.storage.load('high', 0), 42)
  assert.equal(b.storage.load('high', 0), 10)
  a.destroy()
  b.destroy()
})

test('invalid init values and unsafe destinations fail before mounting', () => {
  const url = new URL('https://studio.example/')
  url.username = 'example'
  for (const bad of [
    { id: undefined },
    { id: 'a:b' },
    { name: ' ' },
    { supportUrl: 'javascript:void(0)' },
    { catalogUrl: url.href },
  ])
    assert.throws(() => createGame({ id: 'alpha', name: 'Alpha', ...bad }))
  for (const path of [
    '//another.example/submit',
    '/../other',
    '/submit?private=true',
    'https://another.example/room',
  ]) {
    assert.throws(() => submitTo(path))
    assert.throws(() => roomClient(path))
  }
})

test('the plain browser bundle runs with no account, storage writes or network on init', () => {
  const dom = new JSDOM('<main></main>', {
    url: 'https://game.example/',
    runScripts: 'outside-only',
  })
  const w = dom.window
  try {
    const requests = []
    w.fetch = (...args) => {
      requests.push(args)
      return Promise.resolve()
    }
    runInContext(readFileSync('dist/index.global.js', 'utf8'), dom.getInternalVMContext())
    const game = w.WebGamesSDK.createGame({ id: 'demo', name: 'Demo' })
    game.init()
    assert.equal(w.localStorage.length, 0)
    assert.equal(game.analytics.enabled(), false)
    assert.deepEqual(requests, [])
    game.destroy()
  } finally {
    w.close()
  }
})

test('room headers are resolved per request and never enter the body or URL', async () => {
  const sent = []
  let session = 'first'
  const client = roomClient('/rooms/demo', {
    headers: () => ({ 'X-Test-Session': session }),
    request: async (path, init) => {
      sent.push({ path, ...init })
      return Response.json({ state: {}, version: sent.length })
    },
  })
  await client.read()
  session = 'second'
  await client.act('play', 1)
  assert.deepEqual(
    sent.map((r) => r.headers.get('X-Test-Session')),
    ['first', 'second'],
  )
  assert.equal(sent[1].body, JSON.stringify({ action: 'play', version: 1 }))
  for (const req of sent) {
    assert.equal(req.path, '/rooms/demo')
    assert.equal(req.mode, 'same-origin')
    assert.equal(req.redirect, 'error')
    assert.equal(req.referrerPolicy, 'no-referrer')
  }
})

test('feedback transport omits credentials and waits for an explicit acknowledgement', async (t) => {
  const replies = [
    Response.json({}),
    Response.json({ accepted: true }),
    new Response(null, { status: 429 }),
  ]
  const calls = []
  t.mock.method(globalThis, 'fetch', async (path, init) => {
    calls.push({ path, ...init })
    return replies.shift()
  })
  const send = submitTo('/feedback')
  for (const status of [502, 200, 429]) assert.equal(await send({ message: 'Demo' }), status)
  for (const req of calls) {
    assert.equal(req.credentials, 'omit')
    assert.equal(req.mode, 'same-origin')
    assert.equal(req.redirect, 'error')
  }
})

test('discovery strips unused settings, respects custom ingestion and supports teardown', () => {
  const config = {
    id: 'alpha',
    url: 'https://game.example/',
    token: 'phc_' + 'example',
    host: 'https://events.example',
    extra: 'private-setting',
  }
  const code = discoveryScript(config)
  assert.ok(!code.includes(config.extra))
  for (const invalid of [
    { url: config.url + '?private=yes' },
    { url: config.url + '#invite' },
    { host: 'http://events.example' },
    { host: 'https://events.example/other' },
    { region: 'us' },
    { token: 'wrong-key-type' },
  ])
    assert.throws(() => discoveryScript({ ...config, ...invalid }))
  const w = new JSDOM('<input data-game-stats type="checkbox">', {
    url: config.url,
    runScripts: 'outside-only',
  }).window
  try {
    const calls = []
    w.fetch = async (url, init) => {
      calls.push({ url, ...init })
    }
    const stop = w.eval(code)
    assert.equal(calls.length, 0)
    w.document.querySelector('input').click()
    assert.equal(calls[0].url, 'https://events.example/i/v0/e/')
    assert.equal(calls[0].redirect, 'error')
    assert.equal(calls[0].credentials, 'omit')
    stop()
    w.dispatchEvent(new w.Event('game:start'))
    assert.equal(calls.length, 1)
  } finally {
    w.close()
  }
})

test('a failed provider response does not count as a delivered metric', async () => {
  const sink = posthog(
    { host: 'https://metrics.example', token: 'demo' },
    async () => new Response(null, { status: 503 }),
  )
  await assert.rejects(sink({ id: 'demo', event: 'completed', properties: {} }), /delivery failed/)
})

test('CLI generates separate, unbranded outputs and flags stale measurement files', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'web-sdk-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  function build(id, extra = {}) {
    const dir = join(root, id),
      path = join(root, id + '.json')
    const config = {
      id,
      name: id,
      icon: '/icon.png',
      icon512: '/large.png',
      seo: { url: 'https://' + id + '.example/', description: 'Short demo' },
      ...extra,
    }
    writeFileSync(path, JSON.stringify(config))
    return spawnSync(process.execPath, ['scripts/cli.mjs', path, dir], { encoding: 'utf8' })
  }
  const measurement = { token: 'phc_' + 'example', region: 'us', unused: 'do-not-copy' }
  assert.equal(build('alpha', { measurement }).status, 0)
  assert.equal(build('beta', { feedback: true, secret: 'do-not-copy' }).status, 0)
  for (const id of ['alpha', 'beta']) {
    const dir = join(root, id)
    const files = readdirSync(dir)
    assert.equal(files.includes('game-discovery.js'), id === 'alpha')
    assert.equal(files.includes('game-feedback.mjs'), id === 'beta')
    assert.ok(!files.includes('game-posthog.mjs'))
    const text = files.map((f) => readFileSync(join(dir, f), 'utf8')).join('\n')
    assert.ok(!text.includes('do-not-copy'))
    assert.ok(!text.includes(id === 'alpha' ? 'beta.example' : 'alpha.example'))
    assert.equal(text.includes(measurement.token), id === 'alpha')
    assert.equal(JSON.parse(readFileSync(join(dir, 'site.webmanifest'))).name, id)
  }
  const disabled = build('alpha')
  assert.notEqual(disabled.status, 0)
  assert.match(disabled.stderr, /Remove disabled SDK output/)
})
test('distribution checks flag sensitive paths and synthetic credentials without printing values', () => {
  for (const path of ['.env', 'tmp/client.key', 'etc/.npmrc', 'data.sqlite', 'secrets.zip'])
    assert.throws(() => verifyText(path, ''))
  const secret = 'ghp_' + 'a'.repeat(36)
  assert.throws(
    () => verifyText('bundle.js', secret),
    (e) => !e.message.includes(secret),
  )
})
