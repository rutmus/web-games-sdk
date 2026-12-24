import { execFileSync } from 'node:child_process'
import { readFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { verifyText } from './check-public.mjs'

const npm = (args, cwd) => {
  const cli = process.env.npm_execpath
  return execFileSync(cli ? process.execPath : 'npm', cli ? [cli, ...args] : args, {
    cwd,
    encoding: 'utf8',
  })
}
const pkg = JSON.parse(readFileSync('package.json'))
assert.equal(pkg.name, '@rutmus/web-games-sdk')
assert.equal(pkg.license, 'MIT')
assert.equal(pkg.publishConfig.access, 'public')
assert.ok(!pkg.private)
assert.equal(Object.keys(pkg.dependencies ?? {}).length, 0)
const tmp = mkdtempSync(join(tmpdir(), 'web-games-consumer-'))
try {
  const [pack] = JSON.parse(npm(['pack', '--pack-destination', tmp, '--ignore-scripts', '--json']))
  const paths = new Set(pack.files.map((file) => file.path))
  for (const specifier of Object.values(pkg.exports)) {
    for (const target of typeof specifier === 'string' ? [specifier] : Object.values(specifier))
      assert.ok(paths.has(target.slice(2)), target)
  }
  for (const key of [
    'dist/index.global.js',
    'dist/locales.global.js',
    'docs/localization.md',
    'dist/install.global.js',
    'dist/viewport.global.js',
    'scripts/cli.mjs',
    'LICENSE',
    'README.md',
    'SECURITY.md',
    'docs/integration.md',
    'docs/search.md',
  ])
    assert.ok(paths.has(key), key)
  for (const path of paths)
    assert.match(
      path,
      /^(?:dist\/[a-z][a-z0-9]*(?:\.global\.js|\.js|\.d\.ts)|scripts\/cli\.mjs|docs\/[a-z-]+\.md|README\.md|CHANGELOG\.md|SECURITY\.md|CONTRIBUTING\.md|LICENSE|package\.json)$/,
      path,
    )
  writeFileSync(join(tmp, 'package.json'), JSON.stringify({ private: true, type: 'module' }))
  npm(
    [
      'install',
      '--offline',
      '--ignore-scripts',
      '--no-fund',
      '--no-audit',
      '--omit=peer',
      join(tmp, pack.filename),
    ],
    tmp,
  )
  const root = join(tmp, 'node_modules', pkg.name)
  for (const path of paths) verifyText(path, readFileSync(join(root, path), 'utf8'))
  execFileSync(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      `
    import {createGame} from '@rutmus/web-games-sdk'
    import {he} from '@rutmus/web-games-sdk/locales'
    import {memoryRooms} from '@rutmus/web-games-sdk/server'
    import {posthog} from '@rutmus/web-games-sdk/posthog'
    import {manifest} from '@rutmus/web-games-sdk/pwa'
    import {gameSeo} from '@rutmus/web-games-sdk/seo'
    import {gameProfile} from '@rutmus/web-games-sdk/geo'
    import {discoveryScript} from '@rutmus/web-games-sdk/discovery'
    const game=createGame({id:'example',name:'Example',i18n:{messages:{he}}})
    if(!game.i18n.setLocale('he')||game.i18n.t('play')!==he.play)process.exit(1)
    game.destroy()
    if(!memoryRooms()||!posthog||!manifest||!gameSeo||!gameProfile||!discoveryScript)process.exit(1)
  `,
    ],
    { cwd: tmp },
  )
  const cli = join(root, pkg.bin['web-games-sdk'])
  for (const args of [[], ['--check']])
    execFileSync(process.execPath, [cli, 'examples/vanilla/game.json', join(tmp, 'www'), ...args])
  console.log(
    'Verified ' + paths.size + ' packed files, offline install without React, ESM imports and CLI.',
  )
} finally {
  rmSync(tmp, { recursive: true, force: true })
}
