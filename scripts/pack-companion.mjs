import { execFileSync } from 'node:child_process'
import {
  copyFileSync,
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const sdk = JSON.parse(readFileSync('package.json', 'utf8'))
const name = 'web-games-sdk'
const bin = sdk.bin[name]
if (sdk.name !== '@rutmus/web-games-sdk' || !bin || !sdk.exports['./package.json'])
  throw Error('Check the SDK name, package metadata export and CLI before packing.')

const dir = mkdtempSync(join(tmpdir(), 'web-games-companion-'))
try {
  const exports = { './package.json': './package.json' }
  mkdirSync(join(dir, 'dist'))
  for (const [key, entry] of Object.entries(sdk.exports)) {
    if (key === './package.json') continue
    if (key === './flags/*.svg') {
      exports[key] = entry
      cpSync('dist/flags', join(dir, 'dist/flags'), { recursive: true })
      continue
    }
    if (
      !entry.import ||
      !entry.types ||
      !/^(?:\.|\.\/[a-z][a-z0-9-]*)$/.test(key) ||
      key === './index'
    )
      throw Error('Review the companion export for ' + key)
    const path = './dist/' + (key === '.' ? 'index' : key.slice(2))
    const target = sdk.name + key.slice(1)
    exports[key] = { types: path + '.d.ts', import: path + '.js' }
    for (const file of Object.values(exports[key]))
      writeFileSync(join(dir, file), "export * from '" + target + "'\n")
  }

  // Resolve beside the installed SDK so nested and hoisted installs use the same CLI.
  writeFileSync(
    join(dir, 'cli.js'),
    `#!/usr/bin/env node
await import(new URL('${bin}', import.meta.resolve('${sdk.name}/package.json')))
`,
    { mode: 0o755 },
  )
  const manifest = {
    name,
    version: sdk.version,
    description: 'Short import path and CLI for @rutmus/web-games-sdk, the Web Games SDK.',
    license: sdk.license,
    type: 'module',
    sideEffects: false,
    engines: sdk.engines,
    main: exports['.'].import,
    types: exports['.'].types,
    exports,
    bin: { [name]: 'cli.js' },
    dependencies: { [sdk.name]: sdk.version },
    peerDependencies: sdk.peerDependencies,
    peerDependenciesMeta: sdk.peerDependenciesMeta,
    repository: sdk.repository,
    homepage: sdk.homepage,
    bugs: sdk.bugs,
    publishConfig: { access: 'public' },
  }
  writeFileSync(join(dir, 'package.json'), JSON.stringify(manifest, null, 2) + '\n')
  copyFileSync('LICENSE', join(dir, 'LICENSE'))
  copyFileSync('scripts/companion/README.md', join(dir, 'README.md'))
  const npm = process.env.npm_execpath
  const args = [
    'pack',
    '--ignore-scripts',
    '--pack-destination',
    resolve(process.argv[2] ?? '.'),
    '--json',
  ]
  execFileSync(npm ? process.execPath : 'npm', npm ? [npm, ...args] : args, {
    cwd: dir,
    stdio: 'inherit',
  })
} finally {
  rmSync(dir, { recursive: true, force: true })
}
