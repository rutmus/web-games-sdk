import { execFileSync } from 'node:child_process'
import {
  copyFileSync,
  mkdirSync,
  readFileSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import assert from 'node:assert/strict'
import { languageFlags } from '../dist/flags.js'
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
    if (specifier === './dist/flags/*.svg') {
      for (const code of Object.keys(languageFlags))
        assert.ok(paths.has('dist/flags/' + code + '.svg'))
      continue
    }
    for (const target of typeof specifier === 'string' ? [specifier] : Object.values(specifier))
      assert.ok(paths.has(target.slice(2)), target)
  }
  for (const key of [
    'dist/index.global.js',
    'dist/locales.global.js',
    'dist/languages.global.js',
    'docs/localization.md',
    'dist/install.global.js',
    'dist/viewport.global.js',
    'dist/player.global.js',
    'dist/achievements.global.js',
    'dist/achievements.css',
    'docs/achievements.md',
    'dist/player.bundle.mjs',
    'docs/player.md',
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
      /^(?:dist\/achievements\.css|dist\/flags\/[a-z]{2}\.svg|dist\/player\.bundle\.mjs|dist\/[a-z][a-z0-9]*(?:\.global\.js|\.js|\.d\.ts)|scripts\/(?:cli|audit|offline)\.mjs|docs\/[a-z-]+\.md|README\.md|CHANGELOG\.md|SECURITY\.md|CONTRIBUTING\.md|LICENSE|package\.json)$/,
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
    import {createAchievements} from '@rutmus/web-games-sdk/achievements'
    if(typeof createAchievements!=='function')process.exit(1)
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

  const [short] = JSON.parse(
    execFileSync(process.execPath, ['scripts/pack-companion.mjs', tmp], { encoding: 'utf8' }),
  )
  assert.equal(short.name, 'web-games-sdk')
  assert.equal(short.version, pkg.version)
  // Install both local archives together, even before this version exists in the registry.
  npm(
    [
      'install',
      '--offline',
      '--ignore-scripts',
      '--no-fund',
      '--no-audit',
      '--omit=peer',
      join(tmp, pack.filename),
      join(tmp, short.filename),
    ],
    tmp,
  )
  const companion = join(tmp, 'node_modules', short.name)
  const manifest = JSON.parse(readFileSync(join(companion, 'package.json')))
  assert.deepEqual(manifest.dependencies, { [pkg.name]: pkg.version })
  assert.equal(manifest.scripts, undefined)
  assert.deepEqual(Object.keys(manifest.exports).sort(), Object.keys(pkg.exports).sort())
  for (const { path } of short.files) {
    assert.match(
      path,
      /^(?:dist\/flags\/[a-z]{2}\.svg|dist\/player\.bundle\.mjs|dist\/[a-z][a-z0-9-]*\.(?:js|d\.ts)|cli\.js|package\.json|LICENSE|README\.md)$/,
    )
    verifyText(path, readFileSync(join(companion, path), 'utf8'))
  }
  // Both React imports must share the same context, even when a game mixes the names.
  symlinkSync(resolve('node_modules/react'), join(tmp, 'node_modules/react'), 'junction')
  for (const [key, entry] of Object.entries(manifest.exports)) {
    if (key === './package.json' || key === './flags/*.svg') continue
    const target = pkg.name + key.slice(1)
    assert.equal(
      readFileSync(join(companion, entry.types), 'utf8').trim(),
      "export * from '" + target + "'",
    )
  }
  execFileSync(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      `
        import assert from 'node:assert/strict'
        import { readFileSync } from 'node:fs'
        const pkg = JSON.parse(readFileSync('node_modules/web-games-sdk/package.json'))
        for (const key of Object.keys(pkg.exports)) {
          if (key === './package.json') continue
          if (key === './flags/*.svg') {
            const {languageFlags} = await import('@rutmus/web-games-sdk/flags')
            for (const [code, svg] of Object.entries(languageFlags)) {
              for (const name of ['@rutmus/web-games-sdk', 'web-games-sdk']) {
                const path = import.meta.resolve(name + '/flags/' + code + '.svg')
                assert.equal(readFileSync(new URL(path), 'utf8'), svg)
              }
            }
            continue
          }
          const actual = await import('web-games-sdk' + key.slice(1))
          const expected = await import('@rutmus/web-games-sdk' + key.slice(1))
          assert.deepEqual(Object.keys(actual), Object.keys(expected))
          for (const name of Object.keys(expected)) assert.equal(actual[name], expected[name])
        }
      `,
    ],
    { cwd: tmp },
  )
  execFileSync(process.execPath, [
    join(companion, manifest.bin[short.name]),
    'examples/vanilla/game.json',
    join(tmp, 'www'),
    '--check',
  ])
  console.log('Verified the short package, pinned SDK, shared exports, declarations and CLI.')

  // Deliver the exact tarballs that passed the offline installation checks.
  const output = process.env.RELEASE_OUTPUT_DIR
  if (output) {
    mkdirSync(output, { recursive: true })
    copyFileSync(join(tmp, pack.filename), join(output, 'sdk.tgz'))
    copyFileSync(join(tmp, short.filename), join(output, 'companion.tgz'))
  }
} finally {
  rmSync(tmp, { recursive: true, force: true })
}
