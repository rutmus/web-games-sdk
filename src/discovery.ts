/** Report only recognized sources. Drop full URLs, search terms and unknown tags. */
export function aiReferral(referrer: string, page: string) {
  const services = new Map([
    ['chatgpt.com', 'chatgpt'],
    ['chat.openai.com', 'chatgpt'],
    ['claude.ai', 'claude'],
    ['perplexity.ai', 'perplexity'],
    ['gemini.google.com', 'gemini'],
    ['copilot.microsoft.com', 'copilot'],
    ['grok.com', 'grok'],
  ])
  const source = (key: string) => services.get(key.toLowerCase().replace(/^www[.]/, ''))
  try {
    if (referrer) {
      const referring = new URL(referrer)
      const service = source(referring.hostname)
      if (service && referring.protocol === 'https:')
        return { ai_source: service, ai_signal: 'referrer' }
    }
  } catch {}
  try {
    const value = new URL(page).searchParams.get('utm_source')?.toLowerCase() || ''
    const service =
      source(value) || (Array.from(services.values()).includes(value) ? value : undefined)
    if (service) return { ai_source: service, ai_signal: 'campaign' }
  } catch {}
  return {}
}
/** A small optional, first-party consent control. Does not inspect the game or room state. */
export type DiscoveryConfig = {
  id: string
  url: string
  token: string
  region?: 'eu' | 'us'
  /** Use a custom HTTPS ingestion origin instead of a hosted region. */
  host?: string
  /** Optional fixed identifiers. No link targets or DOM text are transmitted. */
  project?: string
  support?: { attribute: string; destination: string }
  startEvent?: string
  /** Also allow these exact routes. Events still use the canonical URL. */
  paths?: string[]
}

// Only these fields may cross the boundary from build settings to browser code.
function settings({
  id,
  url,
  token,
  region,
  host,
  project,
  support,
  startEvent,
  paths,
}: DiscoveryConfig) {
  if (
    typeof id !== 'string' ||
    !/^[a-z0-9-]+$/.test(id) ||
    typeof token !== 'string' ||
    !/^phc_[a-zA-Z0-9_-]+$/.test(token)
  )
    throw Error('Expected a game id and a public project ingestion key')
  if (region !== undefined && (host !== undefined || !['eu', 'us'].includes(region)))
    throw Error('Choose one ingestion host or region')
  const start = new URL(url)
  const origin = new URL(host ?? 'https://' + (region ?? 'eu') + '.i.posthog.com')
  for (const value of [start, origin]) {
    if (value.protocol !== 'https:' || value.username || value.password || /[?#]/.test(value.href))
      throw Error('Use public HTTPS addresses without credentials, queries or fragments')
  }
  if (origin.pathname !== '/') throw Error('Expected an ingestion origin')
  for (const value of [project, startEvent])
    if (value !== undefined && (typeof value !== 'string' || !/^[a-z0-9_:-]+$/.test(value)))
      throw Error('Invalid event setting')
  if (
    support !== undefined &&
    (typeof support?.attribute !== 'string' ||
      !/^data-[a-z0-9-]+$/.test(support.attribute) ||
      typeof support.destination !== 'string' ||
      !/^[a-z0-9-]+$/.test(support.destination))
  )
    throw Error('Invalid support event')
  if (
    paths !== undefined &&
    (!Array.isArray(paths) ||
      paths.some((v) => typeof v !== 'string' || !/^\/(?!\/)[a-zA-Z0-9_/-]*$/.test(v)))
  )
    throw Error('Invalid measurement paths')
  return {
    id,
    url: start.href,
    token,
    host: origin.origin,
    project,
    startEvent,
    paths,
    support: support && { attribute: support.attribute, destination: support.destination },
  }
}

// This function is also emitted as a standalone browser script. Pass all dependencies explicitly.
function activate(
  { id, url, token, host, project, support, startEvent, paths }: ReturnType<typeof settings>,
  classify: typeof aiReferral,
  allowed?: () => boolean,
) {
  const start = new URL(url)
  if (
    location.origin !== start.origin ||
    (location.pathname !== start.pathname && !paths?.includes(location.pathname))
  )
    return () => {}
  const controller = new AbortController()
  const options = { signal: controller.signal }
  const key = 'game.stats.' + id + '.v1'
  const blocked = () =>
    (allowed && !allowed()) ||
    ['1', 'yes'].includes(navigator.doNotTrack ?? '') ||
    (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true
  let revoked = false
  const read = () => {
    if (revoked) return ''
    try {
      const value = JSON.parse(localStorage.getItem(key) || 'null')
      if (value?.until > Date.now() && typeof value.id === 'string' && !blocked())
        return value.id as string
    } catch {}
    return ''
  }
  const source = () => {
    try {
      const r = new URL(document.referrer)
      if (r.protocol === 'https:' || r.protocol === 'http:') return r.hostname
    } catch {}
    return '$direct'
  }
  const ref = source()
  let view = false,
    played = false,
    returning = false,
    visitorId = '',
    session = ''
  const send = (event: string) => {
    const visitor = read()
    if (!visitor || visitor !== visitorId || !session) return
    const properties = {
      distinct_id: visitor,
      $session_id: session,
      $host: start.hostname,
      $pathname: start.pathname,
      $current_url: start.href,
      $referring_domain: ref,
      ...classify(document.referrer, location.href),
      $referrer: ref === '$direct' ? ref : 'https://' + ref + '/',
      $process_person_profile: false,
      $geoip_disable: true,
      $ip: null,
      site: id,
      ...(project ? { project } : {}),
      ...(event === 'support_click' && support ? { destination: support.destination } : {}),
      returning_browser: returning,
    }
    try {
      void fetch(host + '/i/v0/e/', {
        redirect: 'error',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        keepalive: true,
        referrerPolicy: 'no-referrer',
        credentials: 'omit',
        body: JSON.stringify({ api_key: token, event, distinct_id: visitor, properties }),
      }).catch(() => {})
    } catch {}
  }
  const sync = () => {
    if (controller.signal.aborted) return
    for (const box of document.querySelectorAll<HTMLInputElement>('input[data-game-stats]')) {
      box.checked = !!read()
      box.disabled = blocked() || !globalThis.crypto?.randomUUID
    }
  }
  const update = (existing: boolean) => {
    const enabled = read()
    if (!enabled || visitorId !== enabled) {
      visitorId = enabled
      view = played = false
      session = ''
    }
    if (enabled && !view && typeof globalThis.crypto?.randomUUID === 'function') {
      session = crypto.randomUUID()
      view = true
      returning = existing
      send('$pageview')
    }
    sync()
  }
  document.addEventListener(
    'change',
    (e) => {
      const box = e.target
      if (!(box instanceof HTMLInputElement) || !box.matches('input[data-game-stats]')) return
      revoked = true
      try {
        if (box.checked && !blocked()) {
          localStorage.setItem(
            key,
            JSON.stringify({ id: crypto.randomUUID(), until: Date.now() + 180 * 86400000 }),
          )
        } else localStorage.removeItem(key)
        revoked = false
      } catch {}
      update(false)
    },
    options,
  )
  window.addEventListener(
    'storage',
    (e) => {
      if (e.key === key || e.key === null) update(true)
    },
    options,
  )
  window.addEventListener('pageshow', () => update(true), options)
  window.addEventListener('game:preferences', () => queueMicrotask(sync), options)
  window.addEventListener(
    startEvent ?? 'game:start',
    () => {
      if (!view || played || !read()) return
      played = true
      send('game_started')
    },
    options,
  )
  if (support)
    document.addEventListener(
      'click',
      (e) => {
        if (
          !e.defaultPrevented &&
          e.target instanceof Element &&
          e.target.closest('[' + support.attribute + ']')
        )
          send('support_click')
      },
      options,
    )
  update(true)
  return () => controller.abort()
}

export function mountDiscovery(config: DiscoveryConfig, allowed?: () => boolean) {
  return activate(settings(config), aiReferral, allowed)
}

export function discoveryScript(config: DiscoveryConfig, gated = false) {
  const value = JSON.stringify(settings(config)).replaceAll('<', '\\u003c')
  const script = '(' + activate.toString() + ')(' + value + ', ' + aiReferral.toString()
  return gated
    ? 'window.gamePrivacy?.connectDiscovery(allowed => ' + script + ', allowed));\n'
    : script + ');\n'
}
