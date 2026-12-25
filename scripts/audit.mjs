import { readFile, lstat, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { buildGame } from '../dist/build.js'

const digest = (value) => createHash('sha256').update(value).digest('hex')
const safe = (value) =>
  typeof value === 'string' && /^[\w.^~-]{1,80}$/.test(value) ? value : undefined
async function stat(path) {
  try {
    return await lstat(path)
  } catch (e) {
    if (e.code !== 'ENOENT') throw e
  }
}
async function read(dir, name) {
  const path = join(dir, name)
  const file = await stat(path)
  if (!file) return
  if (!file.isFile() || file.size > 5_000_000) throw Error('Unsupported file')
  return readFile(path, 'utf8')
}
// Read only application sources. Never execute scripts or import a project's modules.
async function sources(dir, root = true, depth = 0) {
  const result = []
  if (depth > 7) return result
  for (const item of await readdir(dir, { withFileTypes: true })) {
    const name = item.name
    if (
      name.startsWith('.') ||
      /^(?:node_modules|tests?|checks?|coverage|scripts|vendor|fixtures|__tests__)$/.test(name)
    )
      continue
    if (
      item.isDirectory() &&
      (!root ||
        ['app', 'lib', 'src', 'game', 'pages', 'public', 'dist', 'components', 'client'].includes(
          name,
        ))
    ) {
      result.push(...(await sources(join(dir, name), false, depth + 1)))
    } else if (
      item.isFile() &&
      /\.(?:[cm]?[jt]sx?|html)$/.test(name) &&
      !/(?:^test[-.]|\.(?:spec|test|min)\.|^(?:install-game|game-(?:player|language|privacy|lifecycle|discovery|viewport|feedback|i18n|options|posthog))\.)/.test(
        name,
      )
    ) {
      const file = await stat(join(dir, name))
      if (file.size > 2_000_000) continue
      result.push(
        (await read(dir, name)).replace(/<!--[\s\S]*?-->|\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, ''),
      )
    }
  }
  return result
}
async function inspect(dir, version) {
  const findings = []
  const config = JSON.parse(
    (await read(dir, 'game.json')) ?? (await read(dir, 'game-sdk.json')) ?? 'null',
  )
  if (!safe(config?.id)) throw Error('Missing game config')
  const pkg = JSON.parse((await read(dir, 'package.json')) ?? '{}')
  const deps = { ...pkg.devDependencies, ...pkg.dependencies }
  const pin = deps['@rutmus/web-games-sdk'] ?? deps['web-games-sdk'] ?? config.sdkVersion
  const source = (await sources(dir)).join('\n')
  let receipt, output
  for (const name of ['public', 'dist', '.']) {
    const path = join(dir, name)
    if (!(await stat(path))?.isDirectory()) continue
    const value = await read(path, 'web-games-sdk.json')
    if (value) {
      receipt = JSON.parse(value)
      output = path
      break
    }
  }
  const files = receipt?.sha256 ?? {}
  const installed = safe(pin) ?? safe(receipt?.version)
  if (!installed) findings.push('no SDK pin or receipt')
  else if (installed !== version) findings.push('review SDK version')
  if (config.sdkVersion && config.sdkVersion !== installed) findings.push('config pin mismatch')
  if (receipt) {
    if (
      receipt.game !== config.id ||
      receipt.name !== 'web-games-sdk' ||
      receipt.version !== installed
    )
      findings.push('receipt mismatch')
    for (const [name, hash] of Object.entries(files)) {
      if (!/^[a-z][a-z0-9.-]+$/.test(name)) {
        findings.push('invalid receipt entry')
        continue
      }
      const body = await read(output, name)
      if (body === undefined || digest(body) !== hash) findings.push('missing or modified ' + name)
    }
    if (receipt.version === version) {
      try {
        const html = await read(output, 'index.html')
        const plan = buildGame(config, html)
        for (const [name, text] of Object.entries(plan.files)) {
          if (name === 'index.html' ? text !== html : files[name] !== digest(text))
            findings.push('stale ' + name)
        }
      } catch {
        findings.push('invalid build configuration or markup')
      }
    }
  } else if (/web-games-sdk\s+(?:build\s+)?game.*\.json/.test(JSON.stringify(pkg.scripts)))
    findings.push('missing build receipt')
  const feature = (wired, configured) => (wired ? 'wired' : configured ? 'config' : '-')
  const uses = (file) => source.includes(file)
  const modules = /\bcreateGame\s*\(|<GameProvider\b/.test(source)
  const features = {
    languages: feature(
      uses('game-language.js') || uses('mountLanguages(') || uses('useI18n('),
      config.languages,
    ),
    install: feature(
      uses('install-game.js') ||
        /\bmountInstaller\s*\(/.test(source) ||
        (modules && /\binstall\s*:/.test(source)),
      !!files['install-game.js'],
    ),
    feedback: feature(
      /\bmountFeedback\s*\(/.test(source) || (modules && /\bfeedback\s*:/.test(source)),
      config.feedback,
    ),
    privacy: feature(
      uses('game-privacy.js') ||
        /\bmountPrivacy\s*\(/.test(source) ||
        (modules && /\bprivacy\s*:/.test(source)),
      config.privacy,
    ),
    discovery: feature(
      uses('game-discovery.js') || /\bmountDiscovery\s*\(/.test(source),
      config.measurement,
    ),
    lifecycle: feature(
      uses('game-lifecycle.js') ||
        /\bmountLifecycle\s*\(/.test(source) ||
        (modules && /\blifecycle\s*:/.test(source)),
      config.lifecycle,
    ),
    viewport: feature(
      uses('game-viewport.js') ||
        uses('mountViewport(') ||
        (modules && !/viewport\s*:\s*false/.test(source)),
      !!files['game-viewport.js'],
    ),
    analytics: feature(
      /\b(?:createMetrics|createGameEvents)\s*\(|\.(?:analytics\.track|events\.start)\s*\(/.test(
        source,
      ),
    ),
    settings: feature(
      /\b(?:mountSettings|openSettingsPanel|settingSwitch|syncSettingSwitch|createToggle)\s*\(/.test(
        source,
      ),
    ),
    audio: feature(
      /\b(?:acquireAudioContext|createAudioBus|createAudio)\s*\(|\.audio\.unlock\s*\(/.test(source),
    ),
    saves: feature(
      /\b(?:readSaveJSON|writeSaveJSON|createStorage|createSaveAdapter|createSaveSlot)\s*\(|\.storage\.(?:save|load)\s*\(/.test(
        source,
      ),
    ),
    rooms: feature(/\b(?:roomClient|roomHandler|d1Rooms|memoryRooms)\s*\(/.test(source)),
    search: feature(
      uses('game-page.json') ||
        uses('application/ld+json') ||
        uses('search.json') ||
        /\bgameSeo\s*\(/.test(source),
      config.seo,
    ),
    catalog: feature(
      uses('data-sdk-catalog') || uses('catalogUrl') || uses('gameLink('),
      config.navigation?.catalog,
    ),
    support: feature(
      uses('data-sdk-support') || uses('supportUrl') || uses('supportLink('),
      config.navigation?.support,
    ),
  }
  if (
    features.privacy === '-' &&
    uses('data-open-privacy') &&
    /(?:[a-z-]+-counts|[a-z-]+-privacy)\.js/i.test(source)
  )
    features.privacy = 'custom'
  if (!files['game-discovery.js'] && uses('game-discovery.js') && !config.measurement)
    features.discovery = 'custom'
  for (const [key, value] of Object.entries(features))
    if (value === 'config') findings.push('check ' + key + ' wiring')
  if (uses('data-open-privacy') && features.privacy === '-')
    findings.push('privacy button without a detected handler')
  if (uses('data-install-game') && features.install === '-')
    findings.push('install button without a detected handler')
  if (uses('#install') && !config.installHash && !/installHash\s*:\s*true|hashchange/.test(source))
    findings.push('check #install handling')
  if (config.player) {
    const file = config.player === 'module' ? 'game-player.mjs' : 'game-player.js'
    if (!files[file] || !uses(file)) findings.push('check player bundle wiring')
  }
  const scripts = ['game-privacy.js', 'game-lifecycle.js', 'game-discovery.js']
  for (const name of scripts)
    if (
      uses(name) &&
      receipt &&
      !files[name] &&
      !(name === 'game-discovery.js' && features.discovery === 'custom')
    )
      findings.push('unmanaged ' + name)
  if (
    features.discovery === 'wired' &&
    features.privacy === 'wired' &&
    uses(scripts[0]) &&
    source.indexOf(scripts[2]) >= 0 &&
    source.indexOf(scripts[2]) < source.indexOf(scripts[0])
  )
    findings.push('check privacy script order')
  return { game: config.id, version: installed ?? '-', ...features, findings }
}
export async function audit(args, version) {
  const dirs = args.filter((arg) => !arg.startsWith('--'))
  if (args.some((arg) => arg.startsWith('--') && !['--json', '--strict'].includes(arg)))
    throw Error('Unknown audit option')
  const rows = []
  for (const [index, path] of (dirs.length ? dirs : ['.']).entries()) {
    try {
      if (!(await stat(path))?.isDirectory()) throw Error()
      rows.push(await inspect(path, version))
    } catch {
      rows.push({
        game: 'input-' + (index + 1),
        findings: ['unreadable project or invalid game config'],
      })
    }
  }
  if (args.includes('--json')) console.log(JSON.stringify(rows, null, 2))
  else console.table(rows.map((row) => ({ ...row, findings: row.findings.join(', ') })))
  if (args.includes('--strict') && rows.some((row) => row.findings.length)) process.exitCode = 1
}
