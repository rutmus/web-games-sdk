import { discoveryScript, type DiscoveryConfig } from './discovery.js'
import { privacyScript, type PrivacyOptions } from './privacy.js'
import { mountOffline } from './offline.js'
import { mountLifecycle } from './lifecycle.js'
import { gameProfile, applyGameProfile, type GameProfile } from './geo.js'
import { gameSeo, applyGameHead } from './seo.js'
import { manifest, serviceWorker, type PwaOptions } from './pwa.js'
import { installOptions } from './options.js'
import { gameLink, supportLink } from './services.js'

export type Navigation = { catalog: string; support?: string; source?: string }
export type BuildConfig = PwaOptions &
  (GameProfile | { seo: false }) & {
    id: string
    render?: 'static' | 'framework'
    navigation?: Navigation
    privacy?: Omit<PrivacyOptions, 'id'> & { id?: string }
    measurement?: Omit<DiscoveryConfig, 'id' | 'url'> & { id?: string }
    lifecycle?: boolean
    backNavigation?: boolean
    achievements?: boolean
    player?: 'module' | 'global'
  }

export function gameNavigation(config: Navigation, id: string) {
  return {
    catalog: gameLink(config.catalog),
    ...(config.support ? { support: supportLink(config.support, config.source ?? id) } : {}),
  }
}
/** Update only marked anchors. The caller retains ownership of the document. */
export function applyGameNavigation(html: string, links: ReturnType<typeof gameNavigation>) {
  const seen = new Set<string>()
  const result = html.replace(
    /(<a\s+data-sdk-(catalog|support)\s+[^<>]*?\bhref=")[^"]*"/gi,
    (_, prefix: string, kind: string) => {
      const value = kind === 'catalog' ? links.catalog : links.support
      if (!value) throw Error('Unexpected navigation link ' + kind)
      seen.add(kind)
      return prefix + value.replaceAll('&', '&amp;').replaceAll('"', '&quot;') + '"'
    },
  )
  for (const name of Object.keys(links))
    if (!seen.has(name)) throw Error('Missing navigation link ' + name)
  return result
}
const pretty = (v: unknown) => JSON.stringify(v, null, 2) + '\n'

/** Pure build plan for bundlers and the CLI. No disk access or application code execution. */
export function buildGame(config: BuildConfig, html?: string, replace = false) {
  if (typeof config.id !== 'string' || !/^[a-z0-9-]+$/.test(config.id))
    throw Error('Expected a lowercase game id')
  if (config.render !== undefined && !['framework', 'static'].includes(config.render))
    throw Error('Invalid render mode')
  if (config.privacy !== undefined && (!config.privacy || typeof config.privacy !== 'object'))
    throw Error('Expected privacy options')
  if (config.backNavigation !== undefined && typeof config.backNavigation !== 'boolean')
    throw Error('Expected a backNavigation flag')
  if (config.lifecycle !== undefined && typeof config.lifecycle !== 'boolean')
    throw Error('Expected a lifecycle flag')
  const install = installOptions({ ...config, worker: config.worker ?? '/game-sw.js' })
  if (!install.worker?.endsWith('/game-sw.js')) throw Error('Worker file must be game-sw.js')
  const base = install.worker.slice(0, install.worker.lastIndexOf('/') + 1)
  const files: Record<string, string> = {
    'site.webmanifest': pretty(manifest(config)),
    'game-sw.js': serviceWorker(config),
  }
  const scripts: string[] = []
  function script(name: string, source: string) {
    files[name] = source
    scripts.push('<script defer src="' + base + name + '"></script>')
  }
  if (config.offline?.enabled === true) {
    const modes = config.offline.modes ?? {}
    if (Object.values(modes).some((mode) => mode !== 'offline' && mode !== 'online'))
      throw Error('Invalid offline modes')
    script(
      'game-offline.js',
      'window.gameOffline ??= (' + mountOffline.toString() + ')(' + JSON.stringify(modes) + ');\n',
    )
  }
  const id = config.measurement?.id ?? config.privacy?.id ?? config.id
  if (config.privacy) {
    if (config.privacy.id !== undefined && id !== config.privacy.id)
      throw Error('Privacy and measurement must use the same id')
    script('game-privacy.js', privacyScript({ ...config.privacy, id }))
  }
  if (config.lifecycle) {
    script(
      'game-lifecycle.js',
      'window.gameLifecycle ??= (' +
        mountLifecycle.toString() +
        ')({onChange:detail=>window.dispatchEvent(new CustomEvent("game:lifecycle",{detail}))});\n',
    )
  }
  const links = config.navigation ? gameNavigation(config.navigation, config.id) : undefined
  if (config.seo === false) {
    if (config.measurement || config.render === 'framework')
      throw Error('Measurement and framework mode require SEO settings')
  } else {
    const search = gameSeo(config)
    const profile = gameProfile(config)
    files['sitemap.xml'] = search.sitemap
    files['robots.txt'] = search.robots
    if (config.measurement) {
      if (
        config.privacy &&
        !config.privacy.origins.some(
          (origin) => new URL(origin).origin === new URL(search.url).origin,
        )
      )
        throw Error('Privacy origins must include the canonical origin')
      script(
        'game-discovery.js',
        discoveryScript({ ...config.measurement, id, url: search.url }, !!config.privacy),
      )
    }
    if (config.render === 'framework') {
      const { metadata, guide, json } = search
      files['game-page.json'] = pretty({
        metadata,
        guide,
        json,
        info: profile.content,
        ...(links ? { links } : {}),
      })
    } else {
      const head = [search.head, ...scripts].join('\n')
      if (html !== undefined)
        html = applyGameProfile(applyGameHead(html, head, replace), profile.html)
      else {
        files['game-head.html'] = head + '\n'
        files['game-info.html'] = profile.html + '\n'
      }
    }
  }
  if (config.render !== 'framework') {
    if (links) {
      if (html === undefined) throw Error('Static navigation requires an index.html')
      html = applyGameNavigation(html, links)
    }
    if (html !== undefined && (config.seo !== false || links)) files['index.html'] = html
  }
  return { install, files, scripts, links }
}
