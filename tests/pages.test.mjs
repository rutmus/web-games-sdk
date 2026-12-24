import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { JSDOM } from 'jsdom'
import { memoryRooms } from '../dist/server.js'
import { counterWithStore } from '../examples/server/worker.mjs'
import { roomClient } from '../dist/index.js'

const read = (file) => readFileSync(file, 'utf8')
const { repository } = JSON.parse(read('package.json'))
const repo = new URL(repository.url.replace(/^git\+|\.git$/g, ''))
const [, owner, name] = repo.pathname.split('/')
const home = new URL('https://' + owner + '.github.io/' + name + '/')
const games = ['hello-world/', 'vanilla/', 'react/', 'server/']

test('README and gallery links point to complete demos below the Pages project path', () => {
  const env = { ...process.env }
  delete env.PAGES_BASE
  execFileSync(process.execPath, ['scripts/build-pages.mjs'], { env })
  const readme = read('README.md')
  assert.ok(existsSync('_site/.nojekyll'))
  for (const id of ['', ...games]) {
    const url = new URL(id, home)
    assert.ok(readme.includes('](' + url.href + ')'), url.href)
    const html = read('_site/' + id + 'index.html')
    assert.doesNotMatch(html, /starlight\.example|{{repository}}|demo-head|\.\.\/\.\.\/dist/)
    const dom = new JSDOM(html, { url: url.href })
    try {
      const doc = dom.window.document
      const links = [...doc.links].map((a) => a.href)
      if (id) {
        assert.ok(links.includes(home.href))
        assert.ok(links.includes(repo.href + '/tree/main/examples/' + id.slice(0, -1)))
      } else for (const game of games) assert.ok(links.includes(new URL(game, home).href))
      for (const node of doc.querySelectorAll('[src], [href]')) {
        const asset = new URL(node.getAttribute('href') ?? node.getAttribute('src'), url)
        if (node.localName === 'a' && asset.origin === repo.origin) continue
        assert.ok(asset.href.startsWith(home.href), asset.href)
        const target = '_site/' + asset.pathname.slice(home.pathname.length)
        assert.ok(existsSync(target.endsWith('/') ? target + 'index.html' : target), target)
      }
    } finally {
      dom.window.close()
    }
  }
  for (const id of ['vanilla/', 'react/']) {
    const base = home.pathname + id
    const manifest = JSON.parse(read('_site/' + id + 'site.webmanifest'))
    for (const field of ['scope', 'start_url', 'id']) assert.equal(manifest[field], base)
    for (const { src } of manifest.icons) {
      assert.ok(src.startsWith(base))
      assert.ok(existsSync('_site/' + src.slice(home.pathname.length)))
    }
    const worker = read('_site/' + id + 'game-sw.js')
    assert.ok(worker.includes(JSON.stringify(base)))
    assert.ok(worker.includes(JSON.stringify(manifest.icons[0].src)))
  }
})

test('the local room demo uses the real handler and rejects spectators and old moves', async () => {
  const store = memoryRooms()
  await store.create('demo', { count: 0 })
  function seat(role) {
    const handle = counterWithStore(store, () => role)
    return roomClient('/rooms/demo', {
      request: (path, init) => handle(new Request(new URL(path, home), init), 'demo'),
    })
  }
  const player = seat('player')
  const spectator = seat('spectator')
  const original = await player.read()
  assert.equal(original.version, 0)
  const updated = await player.act('increment', original.version)
  assert.deepEqual(updated, { version: 1, state: { count: 1 } })
  await assert.rejects(spectator.act('increment', updated.version), { status: 422 })
  await assert.rejects(player.act('increment', original.version), { status: 409 })
  assert.deepEqual(await spectator.read(), updated)
})
