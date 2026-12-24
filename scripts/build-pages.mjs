import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { browserBundle, reactShell, icon } from './example-assets.mjs'
import { verifyText } from './check-public.mjs'

const read = (file) => readFileSync(file, 'utf8')
const repo = JSON.parse(read('package.json')).repository.url.replace(/^git\+|\.git$/g, '')
const base = process.env.PAGES_BASE ?? '/' + repo.split('/').at(-1) + '/'
if (!/^\/(?:[\w.-]+\/)*$/.test(base) || base.split('/').some((s) => s === '.' || s === '..'))
  throw Error('Expected a site path like /my-project/ or /')

const out = '_site'
rmSync(out, { recursive: true, force: true })
// Only publish the explicit runtime files below. Never copy the checkout or local configs.
function emit(path, data) {
  if (!path.endsWith('.png')) verifyText(path, Buffer.from(data).toString('utf8'))
  const target = join(out, path)
  mkdirSync(dirname(target), { recursive: true })
  writeFileSync(target, data)
}

function page(id, html) {
  const css = `<style>
    .examples-nav {position:absolute;top:0;left:0;right:0;display:flex;justify-content:space-between;z-index:1;padding:env(safe-area-inset-top) .65rem 0}
    .examples-nav a {padding:.8rem .55rem;font:600 .95rem system-ui;color:#d1e2ff;text-decoration:none}
    .examples-nav a:hover {text-decoration:underline}
    body main {padding-top:max(3.5rem,calc(3rem + env(safe-area-inset-top)))}
    @media (max-height:500px) and (min-width:650px) { body main {padding-top:.5rem} }
  </style>`
  const nav = `<nav class="examples-nav" aria-label="Example">
    <a href="../">← Examples</a>
    <a href="${repo}/tree/main/examples/${id}">Source ↗︎</a>
  </nav>`
  emit(
    id + '/index.html',
    html.replace('</head>', css + '</head>').replace('<body>', '<body>' + nav),
  )
}

const hello = read('examples/hello-world/index.html')
const planet = hello.match(/<svg[\s\S]*?<\/svg>/)[0].replace(/<path id="sleep"[^>]*>/, '')
emit('.nojekyll', '')
emit('LICENSE.txt', read('LICENSE'))
emit(
  'index.html',
  read('examples/index.html').replaceAll('{{repository}}', repo).replace('<!-- planet -->', planet),
)
page('hello-world', hello.replace('../../dist/index.global.js', 'sdk.js'))
emit('hello-world/sdk.js', read('dist/index.global.js'))
page('server', read('examples/server/index.html'))
emit('server/game.js', await browserBundle('examples/server/demo.js'))

const licenses = new Set(
  ['react', 'react-dom', 'scheduler'].map((name) => read('node_modules/' + name + '/LICENSE')),
)
emit('react/LICENSE.txt', 'React, React DOM and Scheduler\n\n' + [...licenses].join('\n'))
const shell = read('examples/vanilla/index.html')
const template = JSON.parse(read('examples/vanilla/game.json'))
for (const id of ['vanilla', 'react']) {
  const react = id === 'react'
  const name = 'Starlight · ' + (react ? 'React' : 'Vanilla JS')
  const folder = id + '/'
  const start = base + folder
  const config = {
    ...template,
    name,
    start,
    id: 'starlight-' + id,
    seo: false,
    feedback: !react,
    worker: start + 'game-sw.js',
    icon: start + 'star-192.png',
    icon512: start + 'star-512.png',
  }
  const dir = mkdtempSync(join(tmpdir(), 'web-games-demo-'))
  try {
    const file = join(dir, 'game.json')
    writeFileSync(file, JSON.stringify(config))
    execFileSync(process.execPath, ['scripts/cli.mjs', file, dir])
    for (const path of ['site.webmanifest', 'game-sw.js'])
      emit(folder + path, read(join(dir, path)))
    if (!react) {
      for (const path of ['game-viewport.js', 'install-game.js'])
        emit(folder + path, read(join(dir, path)))
      // Bundle the generated ESM helpers with the demo, independent of the host's .mjs MIME type.
      const entry = join(dir, 'game.js')
      writeFileSync(entry, read('examples/vanilla/game.js'))
      emit(folder + 'game.js', await browserBundle(entry))
    } else {
      emit(folder + 'game.js', await browserBundle('examples/react/main.tsx'))
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
  for (const size of [192, 512]) emit(folder + 'star-' + size + '.png', icon(size))
  const html = shell.replace('<!-- demo-head -->', '<title>' + name + '</title>')
  page(id, react ? reactShell(html) : html)
}
console.log('Built examples in ' + out + ' for ' + base)
