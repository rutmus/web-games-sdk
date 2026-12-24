// A local-only sample with a fixed file list. No uploaded data or service accounts.
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { browserBundle, reactShell, icon } from './example-assets.mjs'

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
    'game-i18n.mjs',
  ])
    files.set('/' + f, readFileSync(out + f))
  if (react) {
    files.set('/game.js', await browserBundle('examples/react/main.tsx'))
    files.set('/', reactShell(view))
  } else {
    files.set('/game.js', readFileSync(root + 'game.js'))
    files.set('/', view)
  }

  for (const size of [192, 512]) files.set('/star-' + size + '.png', icon(size))
  return files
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
