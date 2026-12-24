import { readFileSync } from 'node:fs'
import { build } from 'esbuild'
import { crc32, deflateSync } from 'node:zlib'

export async function browserBundle(entry) {
  const result = await build({
    entryPoints: [entry],
    bundle: true,
    write: false,
    format: 'esm',
    jsx: 'automatic',
    minify: true,
    target: 'es2022',
    define: { 'process.env.NODE_ENV': '"production"' },
  })
  return result.outputFiles[0].contents
}

export function reactShell(view) {
  return view
    .replace(/<script\s+src="(?:game-viewport|install-game)\.js"[^>]*><\/script>/g, '')
    .replace('</style>', readFileSync('examples/react/style.css', 'utf8') + '</style>')
    .replace(/<main>[\s\S]*?<\/main>/, '<div id="root"></div>')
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
export function icon(size) {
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
