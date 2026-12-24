// A local-only sample with a fixed file list. No uploaded data or service accounts.
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { build } from 'esbuild'
import { deflateSync } from 'node:zlib'
import { crc32 } from 'node:zlib'

const files = process.argv.includes('--hello')
  ? new Map([
      ['/', readFileSync('examples/hello-world/index.html')],
      ['/dist/index.global.js', readFileSync('dist/index.global.js')],
    ])
  : await starlight()

async function starlight() {
  const root = 'examples/vanilla/'
  const out = root + 'generated/'
  execFileSync(process.execPath, ['scripts/cli.mjs', root + 'game.json', out])
  const react = process.argv.includes('--react')
  const view = readFileSync(root + 'index.html', 'utf8').replace('<!-- demo-head -->', () =>
    readFileSync(out + 'game-head.html', 'utf8'),
  )
  const files = new Map()
  for (const f of [
    'site.webmanifest',
    'game-sw.js',
    'game-viewport.js',
    'install-game.js',
    'game-feedback.mjs',
    'game-options.mjs',
  ])
    files.set('/' + f, readFileSync(out + f))
  if (react) {
    const result = await build({
      entryPoints: ['examples/react/main.tsx'],
      bundle: true,
      write: false,
      format: 'esm',
      jsx: 'automatic',
      define: { 'process.env.NODE_ENV': '"production"' },
    })
    files.set('/game.js', result.outputFiles[0].contents)
    files.set(
      '/',
      view
        .replace(/<script\s+src="\/(?:game-viewport|install-game)\.js"[^>]*><\/script>/g, '')
        .replace(/<main>[\s\S]*?<\/main>/, '<div id="root"></div>'),
    )
  } else {
    files.set('/game.js', readFileSync(root + 'game.js'))
    files.set('/', view)
  }

  for (const size of [192, 512]) files.set('/star-' + size + '.png', icon(size))
  return files
}
// Two local PWA icons, rendered as a four-point star without third-party assets.
function word(value) {
  const n = Buffer.alloc(4)
  n.writeUInt32BE(value)
  return n
}
function chunk(label, payload) {
  const d = Buffer.concat([Buffer.from(label), payload])
  return Buffer.concat([word(payload.length), d, word(crc32(d))])
}
function icon(size) {
  const raw = Buffer.alloc(size * (size * 3 + 1))
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const star = Math.sqrt(Math.abs(x / size - 0.5)) + Math.sqrt(Math.abs(y / size - 0.5)) < 0.6
      raw.writeUIntBE(star ? 0xf5d971 : 0x142844, y * (size * 3 + 1) + 1 + 3 * x, 3)
    }
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([word(size), word(size), Buffer.from([8, 2, 0, 0, 0])])),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}
if (process.argv.includes('--check')) {
  console.log('Demo compiled and assets ready.')
  process.exit(0)
}
createServer((req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname
  if (!files.has(path)) {
    res.writeHead(404)
    res.end()
    return
  }
  res.setHeader(
    'content-type',
    path === '/'
      ? 'text/html; charset=utf-8'
      : path.endsWith('.png')
        ? 'image/png'
        : path.endsWith('webmanifest')
          ? 'application/manifest+json'
          : 'text/javascript',
  )
  res.end(files.get(path))
}).listen(4318, '127.0.0.1', () => console.log('Demo running at http://127.0.0.1:4318'))
