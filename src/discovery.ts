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
}

// Only these fields may cross the boundary from build settings to browser code.
function settings({ id, url, token, region, host }: DiscoveryConfig) {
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
  return { id, url: start.href, token, host: origin.origin }
}

// This function is also emitted as a standalone browser script. Pass all dependencies explicitly.
function activate(
  { id, url, token, host }: ReturnType<typeof settings>,
  classify: typeof aiReferral,
) {
  const start = new URL(url)
  if (location.origin !== start.origin || location.pathname !== start.pathname) return () => {}
  const controller = new AbortController()
  const options = { signal: controller.signal }
  const key = 'game.stats.' + id + '.v1'
  const blocked = () =>
    navigator.doNotTrack === '1' ||
    (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true
  const read = () => {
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
    session = ''
  const send = (event: string) => {
    const visitor = read()
    if (!visitor || !session) return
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
    if (!enabled) {
      view = played = false
      session = ''
    } else if (!view && typeof globalThis.crypto?.randomUUID === 'function') {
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
      try {
        if (box.checked && !blocked()) {
          localStorage.setItem(
            key,
            JSON.stringify({ id: crypto.randomUUID(), until: Date.now() + 180 * 86400000 }),
          )
        } else localStorage.removeItem(key)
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
  window.addEventListener('game:preferences', () => queueMicrotask(sync), options)
  window.addEventListener(
    'game:start',
    () => {
      if (!view || played || !read()) return
      played = true
      send('game_started')
    },
    options,
  )
  update(true)
  return () => controller.abort()
}

export function mountDiscovery(config: DiscoveryConfig) {
  return activate(settings(config), aiReferral)
}

export function discoveryScript(config: DiscoveryConfig) {
  const value = JSON.stringify(settings(config)).replaceAll('<', '\\u003c')
  return '(' + activate.toString() + ')(' + value + ', ' + aiReferral.toString() + ');\n'
}
