import { build } from 'esbuild'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
import { execFileSync } from 'node:child_process'
import { readFileSync, rmSync } from 'node:fs'
const { version } = JSON.parse(readFileSync('package.json', 'utf8'))
rmSync('dist', { recursive: true, force: true })
execFileSync(process.execPath, [require.resolve('typescript/bin/tsc'), '-p', 'tsconfig.json'], {
  stdio: 'inherit',
})
const shared = {
  bundle: true,
  platform: 'browser',
  target: 'es2022',
  charset: 'utf8',
  legalComments: 'none',
  banner: { js: '/*! Web Games SDK v' + version + ' | MIT */' },
}
await Promise.all(
  ['viewport', 'install', 'index', 'locales'].map((name) =>
    build({
      ...shared,
      entryPoints: ['src/' + name + '.ts'],
      format: 'iife',
      globalName:
        name === 'index' ? 'WebGamesSDK' : name === 'locales' ? 'WebGamesLocales' : 'GameModule',
      outfile: 'dist/' + name + '.global.js',
    }),
  ),
)
