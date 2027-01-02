import { createHash } from 'node:crypto'
import { lstat, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const digest = (data) => createHash('sha256').update(data).digest('hex')
const extension =
  /\.(?:m?js|css|json|webmanifest|woff2?|ttf|otf|png|jpe?g|webp|svg|avif|ico|gif|mp3|m4a|ogg|wav|webm|wasm)$/i
const reserved = /^(?:api|auth|admin|signin|signout|account|support-admin)(?:\/|$)/i
const filename = 'offline-sw.js'

function safe(path) {
  if (
    typeof path !== 'string' ||
    !/^[a-zA-Z0-9_./-]+$/.test(path) ||
    path.split('/').some((s) => !s || s.startsWith('.')) ||
    reserved.test(path)
  )
    throw Error('Expected a public relative path: ' + path)
  return path
}

async function filePath(dir, path) {
  for (const part of safe(path).split('/')) {
    dir = join(dir, part)
    if ((await lstat(dir)).isSymbolicLink()) throw Error('Unexpected symlink: ' + path)
  }
  return dir
}

/** Run after bundling. Only scan explicitly selected, public build outputs. */
export async function buildOffline(config, dir) {
  const { id, offline } = config
  if (offline?.enabled !== true || !/^[a-z0-9-]+$/.test(id ?? ''))
    throw Error('Expected an offline game')
  const { assets = [], pages = { '/': 'index.html' }, exclude = [], revisions = [] } = offline
  if (!Object.hasOwn(pages, '/')) throw Error('Missing offline start page')
  if (!Array.isArray(assets) || !assets.length) throw Error('Select public asset directories')
  if (!Array.isArray(revisions) || revisions.some((key) => !/^[a-zA-Z0-9_-]+$/.test(key)))
    throw Error('Invalid revision parameter')
  const omit = exclude.map(safe)
  const files = new Map()
  const routes = {}
  async function add(path) {
    const file = await filePath(dir, path)
    if (!(await lstat(file)).isFile()) throw Error('Expected a file: ' + path)
    files.set('/' + path, await readFile(file))
  }
  for (const [route, path] of Object.entries(pages)) {
    if (route !== '/') {
      if (!route.startsWith('/')) throw Error('Expected an absolute launch route')
      const [base, query, ...rest] = route.slice(1).split('?')
      if (base) safe(base)
      if (
        rest.length ||
        (query !== undefined && !query.split('&').every((part) => /^[\w-]+=[\w.-]+$/.test(part)))
      )
        throw Error('Expected a static route')
    }
    if (typeof path !== 'string' || !path.endsWith('.html')) throw Error('Expected static HTML')
    if (!files.has('/' + path)) await add(path)
    routes[route] = '/' + path
  }
  async function scan(prefix) {
    const root = prefix ? await filePath(dir, prefix) : dir
    for (const entry of await readdir(root, { withFileTypes: true })) {
      const path = prefix ? prefix + '/' + entry.name : entry.name
      if (entry.name.startsWith('.') || reserved.test(path) || entry.name === 'node_modules')
        continue
      if (omit.some((key) => path === key || path.startsWith(key + '/'))) continue
      if (entry.isSymbolicLink()) throw Error('Unexpected symlink: ' + path)
      if (entry.isDirectory()) await scan(path)
      else if (
        extension.test(path) &&
        ![filename, 'game-sw.js', 'web-games-sdk.json'].includes(path) &&
        !/^game-posthog-(?:client|replay)\.js$/.test(entry.name)
      )
        await add(path)
    }
  }
  for (const root of assets) await scan(root === '.' ? '' : safe(root))
  const ordered = [...files].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  const packs = new Map()
  const entries = []
  let parts = [],
    size = 0
  function flush() {
    if (!parts.length) return
    const bytes = Buffer.concat(parts.map(([, body]) => body))
    const hash = digest(bytes)
    packs.set('offline-' + hash + '.bin', bytes)
    let offset = 0
    for (const [path, body] of parts) {
      entries.push([path, [hash, offset, body.length]])
      offset += body.length
    }
    parts = []
    size = 0
  }
  for (const item of ordered) {
    if (size + item[1].length > 512 * 1024) flush()
    parts.push(item)
    size += item[1].length
  }
  flush()
  const headers = offline.headers ?? {}
  for (const [key, value] of Object.entries(headers)) {
    if (
      !/^(content-security-policy|permissions-policy|referrer-policy|x-frame-options)$/i.test(
        key,
      ) ||
      typeof value !== 'string' ||
      /[\r\n]/.test(value)
    )
      throw Error('Invalid offline document header')
  }
  if (typeof id !== 'string' || id.length > 80) throw Error('Invalid id')
  const data = JSON.stringify({ id, entries, routes, revisions, headers })
  const version = digest(data + runWorker.toString())
  const worker = '(' + runWorker.toString() + ')(' + data + ', "' + version + '")\n'
  return { worker, packs }
}

export async function offlineCommand([configPath, dir, flag, ...extra]) {
  if (!configPath || !dir || (flag && flag !== '--check') || extra.length)
    throw Error('Usage: web-games-sdk offline game.json dist [--check]')
  const { worker, packs } = await buildOffline(JSON.parse(await readFile(configPath, 'utf8')), dir)
  for (const [path, source] of [...packs, [filename, Buffer.from(worker)]]) {
    const target = join(dir, path)
    if (flag) {
      if (!(await readFile(target)).equals(source)) throw Error('Stale offline file: ' + path)
    } else {
      const temp = target + '.' + process.pid + '.tmp'
      await writeFile(temp, source, { flag: 'wx' })
      try {
        await rename(temp, target)
      } finally {
        await rm(temp, { force: true })
      }
    }
  }
  if (!flag)
    for (const path of await readdir(dir)) {
      if (/^offline-[a-f0-9]{64}\.bin$/.test(path) && !packs.has(path)) await rm(join(dir, path))
    }
  console.log(
    'Offline:',
    packs.size,
    'packs,',
    [...packs.values()].reduce((n, b) => n + b.length, 0),
    'bytes',
  )
}

// The generated classic service worker is self-contained. Keep helpers in this closure.
function runWorker({ id, entries, routes, revisions, headers }, version) {
  const prefix = 'web-games:' + id + ':'
  const name = prefix + version
  const verified = new Map()
  const files = new Map(entries)
  const hashes = [...new Set(entries.map(([, [hash]]) => hash))]
  const total = hashes.length
  const absolute = (hash) => new URL('/offline-' + hash + '.bin', self.location.origin).href
  const types = {
    html: 'text/html; charset=utf-8',
    js: 'text/javascript',
    mjs: 'text/javascript',
    css: 'text/css',
    json: 'application/json',
    webmanifest: 'application/manifest+json',
    woff: 'font/woff',
    woff2: 'font/woff2',
    ttf: 'font/ttf',
    otf: 'font/otf',
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    webp: 'image/webp',
    svg: 'image/svg+xml',
    avif: 'image/avif',
    ico: 'image/x-icon',
    gif: 'image/gif',
    mp3: 'audio/mpeg',
    ogg: 'audio/ogg',
    m4a: 'audio/mp4',
    wav: 'audio/wav',
    webm: 'video/webm',
    wasm: 'application/wasm',
  }
  let repairing
  async function notify(status, completed) {
    const clients = await self.clients.matchAll({ includeUncontrolled: true, type: 'window' })
    for (const client of clients)
      client.postMessage({ type: 'game:offline:state', status, completed, total })
  }
  async function valid(response, expected) {
    if (!response?.ok || response.redirected || response.status !== 200) return false
    const body = await response.clone().arrayBuffer()
    const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', body))
    return Array.from(bytes, (n) => n.toString(16).padStart(2, '0')).join('') === expected
  }
  async function fill(store, missing) {
    const older = (await caches.keys()).filter((key) => key.startsWith(prefix) && key !== name)
    const pending = [...missing]
    let completed = total - pending.length
    await notify('downloading', completed)
    async function copy() {
      while (pending.length) {
        const path = pending.pop()
        const key = absolute(path)
        const hash = path
        for (const previous of older) {
          const hit = await (await caches.open(previous)).match(key)
          if (await valid(hit, hash)) {
            await store.put(key, hit)
            break
          }
        }
        if (!(await store.match(key))) {
          const result = await fetch(key, {
            credentials: 'omit',
            cache: 'no-cache',
            redirect: 'error',
            signal: AbortSignal.timeout(30000),
          })
          if (!(await valid(result, hash))) throw Error('Offline asset unavailable: ' + path)
          await store.put(key, result)
        }
        completed++
        if (completed % 4 === 0 || completed === total) await notify('downloading', completed)
      }
    }
    const results = await Promise.allSettled([copy(), copy(), copy(), copy()])
    const error = results.find((item) => item.status === 'rejected')
    if (error) throw error.reason
  }
  async function ensure(installing) {
    try {
      const store = await caches.open(name)
      const keys = new Set((await store.keys()).map((request) => request.url))
      const missing = hashes.filter((path) => !keys.has(absolute(path)))
      if (missing.length) await fill(store, missing)
      if (!installing) await notify('ready', total)
    } catch (error) {
      if (installing) await caches.delete(name)
      await notify('unavailable', 0)
      if (installing) throw error
    }
  }
  self.addEventListener('install', (event) => event.waitUntil(ensure(true)))
  self.addEventListener('activate', (event) => {
    event.waitUntil(
      (async () => {
        await self.clients.claim()
        for (const key of await caches.keys()) {
          if (key.startsWith(prefix) && key !== name) await caches.delete(key)
        }
        await notify('ready', total)
      })(),
    )
  })
  self.addEventListener('message', (event) => {
    if (event.data?.type !== 'game:offline:check') return
    repairing ??= ensure(false).finally(() => {
      repairing = undefined
    })
    event.waitUntil(repairing)
  })
  self.addEventListener('fetch', (event) => {
    const request = event.request
    const url = new URL(request.url)
    if (
      request.method !== 'GET' ||
      url.origin !== self.location.origin ||
      request.headers.has('authorization')
    )
      return
    const navigation = request.mode === 'navigate'
    let path = url.pathname
    if (navigation) {
      if (url.search && !Object.hasOwn(routes, path + url.search)) return
      if (url.search) path += url.search
      path = routes[path] ?? path
      if (!path.endsWith('.html')) return
    } else {
      if (path.endsWith('.html')) return
      for (const [key, value] of url.searchParams) {
        if (!revisions.includes(key) || !/^[a-z0-9_.-]{1,128}$/i.test(value)) return
      }
    }
    if (!files.has(path)) return
    // Never mask a live response (including a denial) or put runtime requests into storage.
    event.respondWith(
      fetch(request).catch(async (error) => {
        const [hash, offset, length] = files.get(path)
        let block = verified.get(hash)
        if (!block) {
          const hit = await (await caches.open(name)).match(absolute(hash))
          if (!hit) throw error
          block = await hit.arrayBuffer()
          if (verified.size >= 6) verified.delete(verified.keys().next().value)
          verified.set(hash, block)
        }
        const body = block.slice(offset, offset + length)
        const type = types[path.split('.').pop().toLowerCase()]
        const metadata = {
          ...(navigation ? headers : {}),
          'Content-Type': type,
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
        }
        const range = request.headers.get('range')
        if (range) {
          const bounds = /^bytes=(\d+)-(\d*)$/.exec(range)
          if (!bounds) throw error
          const first = Number(bounds[1]),
            last = Math.min(length - 1, bounds[2] ? Number(bounds[2]) : length - 1)
          if (last < first)
            return new Response(null, {
              status: 416,
              headers: { 'Content-Range': 'bytes */' + length },
            })
          return new Response(body.slice(first, last + 1), {
            status: 206,
            headers: {
              ...metadata,
              'Content-Range': 'bytes ' + first + '-' + last + '/' + length,
              'Content-Length': String(last - first + 1),
              'Accept-Ranges': 'bytes',
            },
          })
        }
        return new Response(body, { headers: metadata })
      }),
    )
  })
}
