#!/usr/bin/env node
import { readFile, writeFile, mkdir, rename, rm, lstat } from 'node:fs/promises'
import { createHash, randomUUID } from 'node:crypto'
import { join, resolve } from 'node:path'
import { createRequire } from 'node:module'
import { validateLabels, validateCatalogPath } from '../dist/languages.js'
import { buildGame } from '../dist/build.js'
const read = (path) => readFile(new URL('../' + path, import.meta.url), 'utf8')
const args = process.argv.slice(2)
if (args[0] === 'offline') {
  const { offlineCommand } = await import('./offline.mjs')
  await offlineCommand(args.slice(1))
} else if (args[0] === 'audit') {
  const { audit } = await import('./audit.mjs')
  await audit(args.slice(1), JSON.parse(await read('package.json')).version)
  process.exitCode ??= 0
} else {
  if (args[0] === 'build') args.shift()
  const [configPath, output, ...flags] = args
  if (
    !configPath ||
    !output ||
    flags.length > 1 ||
    flags.some((f) => !['--check', '--replace'].includes(f))
  ) {
    console.error(
      'Usage: web-games-sdk [build] game.json public [--check | --replace] or web-games-sdk audit [directories...] [--json] [--strict]',
    )
    process.exit(2)
  }
  const check = flags.includes('--check')
  const { version } = JSON.parse(await read('package.json'))
  const name = 'web-games-sdk'
  const config = JSON.parse(await readFile(configPath, 'utf8'))
  if (config.sdkVersion && config.sdkVersion !== version)
    throw Error(
      'This game pins SDK ' + config.sdkVersion + '. Review the change before updating the pin.',
    )
  const { install: o, files } = buildGame(
    config,
    config.render === 'framework' || (config.seo === false && !config.navigation)
      ? undefined
      : await existing('index.html'),
    flags.includes('--replace'),
  )
  if (config.measurement?.posthogJs || config.posthogJs === true) {
    const require = createRequire(resolve(configPath))
    const base = require.resolve('posthog-js/package.json')
    const asset = (file) => readFile(join(base, '..', file), 'utf8')
    files['game-posthog-client.js'] = await asset('dist/module.slim.no-external.js')
    if (config.privacy?.replayNotice || config.measurement?.invitation?.replayNotice)
      files['game-posthog-replay.js'] = await asset('dist/module.full.no-external.js')
    files['game-posthog-LICENSE.txt'] = await asset('LICENSE')
  }
  const managedIndex = 'index.html' in files
  const wrap = async (file, call) =>
    '(function(){\n' +
    (await read('dist/' + file + '.global.js')) +
    '\nGameModule.' +
    call +
    ';\n})();\n'
  const pretty = (object) => JSON.stringify(object, null, 2) + '\n'
  files['game-viewport.js'] = await wrap('viewport', 'mountViewport()')
  files['install-game.js'] = await wrap('install', 'mountInstaller(' + JSON.stringify(o) + ')')
  if (
    config.feedback !== undefined &&
    ![false, true, 'server', 'posthog'].includes(config.feedback)
  )
    throw Error('Expected a feedback flag, server or posthog')
  if (config.feedback) {
    // Ship only the reusable UI and delivery code. The app supplies survey IDs and transport.
    for (const file of [
      'feedback',
      'options',
      'i18n',
      ...(config.feedback === 'posthog' ? ['posthog'] : []),
    ])
      files['game-' + file + '.mjs'] = (await read('dist/' + file + '.js'))
        .replace(/export { postHogBrowser } from .*webprovider[.]js.*$/m, '')
        .replaceAll('./options.js', './game-options.mjs')
        .replaceAll('./i18n.js', './game-i18n.mjs')
  }
  if (config.languages !== undefined && config.languages !== false) {
    const settings = config.languages === true ? {} : config.languages
    if (
      !settings ||
      typeof settings !== 'object' ||
      Array.isArray(settings) ||
      Object.keys(settings).some(
        (k) => !['labels', 'scope', 'hydrate', 'catalog', 'popup'].includes(k),
      ) ||
      (settings.hydrate !== undefined && typeof settings.hydrate !== 'boolean') ||
      (settings.scope !== undefined && typeof settings.scope !== 'string')
    )
      throw Error('Invalid language configuration')
    const popup = settings.popup
    if (
      popup !== undefined &&
      (!popup ||
        typeof popup !== 'object' ||
        Array.isArray(popup) ||
        Object.keys(popup).some((key) => !['className', 'flag'].includes(key)) ||
        (popup.className !== undefined && typeof popup.className !== 'string') ||
        (popup.flag !== undefined && popup.flag !== false))
    )
      throw Error('Invalid language popup configuration')
    if (settings.catalog !== undefined) validateCatalogPath(settings.catalog)
    validateLabels(settings.labels === undefined ? {} : settings.labels)
    files['game-language.js'] = await wrap(
      'languages',
      'mountLanguages(' + JSON.stringify({ ...settings, id: config.id }) + ')',
    )
  }
  if (config.achievements !== undefined && typeof config.achievements !== 'boolean')
    throw Error('Expected achievements flag')
  if (config.achievements) files['game-achievements.css'] = await read('dist/achievements.css')
  if (config.achievements) files['game-achievements.js'] = await read('dist/achievements.global.js')
  if (config.backNavigation === true)
    files['game-navigation.mjs'] = await read('dist/navigation.js')
  if (config.player !== undefined) {
    if (config.player === 'global') files['game-player.js'] = await read('dist/player.global.js')
    else if (config.player === 'module')
      files['game-player.mjs'] = await read('dist/player.bundle.mjs')
    else throw Error('Expected player to be module or global')
  }
  const hash = (t) => createHash('sha256').update(t).digest('hex')
  const receipt = 'web-games-sdk.json'
  files[receipt] = pretty({
    name,
    version,
    game: config.id,
    sha256: Object.fromEntries(
      Object.entries(files)
        .filter(([file]) => file !== 'index.html')
        .map(([key, value]) => [key, hash(value)]),
    ),
  })
  async function existing(file) {
    try {
      const path = join(output, file)
      if (!(await lstat(path)).isFile()) throw Error('Refusing to replace a non-file at ' + path)
      return await readFile(path, 'utf8')
    } catch (error) {
      if (error.code === 'ENOENT') return
      throw error
    }
  }
  const old = JSON.parse((await existing(receipt)) ?? '{}')
  // A previous measurement script may still contain an ingestion key. Never silently
  // leave disabled modules in the output. The caller owns removal and deployment.
  for (const file of [
    'game-language.js',
    'game-achievements.js',
    'game-achievements.css',
    'game-discovery.js',
    'game-posthog-client.js',
    'game-posthog-replay.js',
    'game-posthog-LICENSE.txt',
    'game-privacy.js',
    'game-lifecycle.js',
    'game-navigation.mjs',
    'game-page.json',
    'game-head.html',
    'game-info.html',
    'game-posthog.mjs',
    'game-feedback.mjs',
    'game-options.mjs',
    'game-i18n.mjs',
  ]) {
    if (!(file in files) && old.sha256?.[file] && (await existing(file)) !== undefined)
      throw Error('Remove disabled SDK output before continuing: ' + file)
  }
  const changed = []
  for (const [file, value] of Object.entries(files)) {
    const current = await existing(file)
    if (value === current) continue
    if (
      !check &&
      !flags.includes('--replace') &&
      current !== undefined &&
      !(file === 'index.html' && managedIndex)
    ) {
      const previous =
        old.name === name &&
        old.game === config.id &&
        (file === receipt || old.sha256?.[file] === hash(current))
      if (!previous)
        throw Error('Existing or modified ' + file + '. Review it before using --replace.')
    }
    changed.push(file)
  }
  if (check && changed.length) throw Error('Missing or out-of-date files: ' + changed.join(', '))
  if (!check) {
    await mkdir(output, { recursive: true })
    for (const file of changed) {
      const temp = join(output, '.game-' + randomUUID())
      try {
        await writeFile(temp, files[file], { flag: 'wx' })
        await rename(temp, join(output, file))
      } finally {
        await rm(temp, { force: true })
      }
    }
  }
  console.log(
    name +
      ' ' +
      version +
      ' · ' +
      config.id +
      ' · ' +
      (check ? 'verified' : changed.length + ' files updated'),
  )
}
