import { build } from 'esbuild'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
import { execFileSync } from 'node:child_process'
import { readFileSync, rmSync, copyFileSync, mkdirSync, writeFileSync } from 'node:fs'
const { version } = JSON.parse(readFileSync('package.json', 'utf8'))
rmSync('dist', { recursive: true, force: true })
execFileSync(process.execPath, [require.resolve('typescript/bin/tsc'), '-p', 'tsconfig.json'], {
  stdio: 'inherit',
})
copyFileSync('src/achievements.css', 'dist/achievements.css')
// Ship the same SVGs for hosts with a self-only image policy and for asset imports.
const { languageFlags } = await import('../dist/flags.js')
mkdirSync('dist/flags')
for (const [tag, svg] of Object.entries(languageFlags))
  writeFileSync('dist/flags/' + tag + '.svg', svg)
const flagNotice = readFileSync('LICENSE', 'utf8').split('Flag SVGs from ')[1]
const shared = {
  bundle: true,
  platform: 'browser',
  target: 'es2022',
  charset: 'utf8',
  legalComments: 'none',
  banner: { js: '/*! Web Games SDK v' + version + ' | MIT */' },
}
await Promise.all(
  ['viewport', 'install', 'index', 'locales', 'languages', 'achievements', 'player'].map((name) =>
    build({
      ...shared,
      ...(name === 'languages'
        ? { banner: { js: shared.banner.js + '\n/*! Flag SVGs from ' + flagNotice + ' */' } }
        : {}),
      entryPoints: ['src/' + name + '.ts'],
      format: 'iife',
      minify: name === 'languages',
      globalName:
        name === 'achievements'
          ? 'GameAchievements'
          : name === 'player'
            ? 'GamePlayer'
            : name === 'index'
              ? 'WebGamesSDK'
              : name === 'locales'
                ? 'WebGamesLocales'
                : 'GameModule',
      outfile: 'dist/' + name + '.global.js',
    }),
  ),
)

await build({
  ...shared,
  entryPoints: ['src/player.ts'],
  format: 'esm',
  outfile: 'dist/player.bundle.mjs',
})
