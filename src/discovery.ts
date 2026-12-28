import { mountHomeInvitation } from './home.js'
export { mountHomeInvitation, type HomeInvitationOptions } from './home.js'
import { postHogBrowser } from './webprovider.js'
import type { AnalyticsProvider } from './providers.js'
import type { MeasurementGate } from './privacy.js'
import { invitation, invite, type Invitation } from './engagement.js'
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
  /** Offer optional analytics at a safe break after multiple starts. */
  invitation?: Invitation
  /** Use the official posthog-js slim browser module from the game's own origin. */
  posthogJs?: boolean
  /** Track every start and explicit outcome. No game payloads or input are read. */
  rounds?: boolean
  /** Optional finite vocabulary for advanced-consent events. No arbitrary values. */
  milestones?: { names: string[]; fields: Record<string, string[]> }
}

// Only these fields may cross the boundary from build settings to browser code.
function settings(
  {
    id,
    url,
    token,
    region,
    host,
    project,
    support,
    startEvent,
    paths,
    invitation: prompt,
    posthogJs,
    rounds,
    milestones,
  }: Omit<DiscoveryConfig, 'token'> & { token?: string },
  injected = false,
) {
  if (
    typeof id !== 'string' ||
    !/^[a-z0-9-]+$/.test(id) ||
    (!injected && (typeof token !== 'string' || !/^phc_[a-zA-Z0-9_-]+$/.test(token)))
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
  if (posthogJs !== undefined && typeof posthogJs !== 'boolean') throw Error('Invalid PostHog flag')
  const vocabulary = (values: unknown): values is string[] =>
    Array.isArray(values) &&
    values.length > 0 &&
    values.every((v) => typeof v === 'string' && /^[a-z0-9_-]{1,64}$/.test(v))
  if (
    milestones !== undefined &&
    (!vocabulary(milestones?.names) ||
      milestones.names.some((n) => ['game_started', 'game_ended', 'support_click'].includes(n)) ||
      !milestones.fields ||
      typeof milestones.fields !== 'object' ||
      Array.isArray(milestones.fields) ||
      Object.entries(milestones.fields).some(
        ([key, values]) => !/^game_[a-z0-9_]{1,40}$/.test(key) || !vocabulary(values),
      ))
  )
    throw Error('Invalid milestone vocabulary')
  return {
    ...(milestones
      ? {
          milestones: {
            names: [...milestones.names],
            fields: Object.fromEntries(
              Object.entries(milestones.fields).map(([k, v]) => [k, [...v]]),
            ),
          },
        }
      : {}),
    ...(prompt !== undefined ? { prompt: invitation(prompt) } : {}),
    ...(rounds === true ? { rounds: true } : {}),
    ...(posthogJs ? { posthogJs: true } : {}),
    id,
    url: start.href,
    token: token ?? '',
    host: origin.origin,
    project,
    startEvent,
    paths,
    support: support && { attribute: support.attribute, destination: support.destination },
  }
}

// This function is also emitted as a standalone browser script. Pass all dependencies explicitly.
function activate(
  {
    id,
    url,
    token,
    host,
    project,
    support,
    startEvent,
    paths,
    prompt,
    posthogJs,
    rounds,
    milestones,
  }: ReturnType<typeof settings>,
  classify: typeof aiReferral,
  install: typeof invite | undefined,
  home: typeof mountHomeInvitation | undefined,
  provider: AnalyticsProvider | undefined,
  allowed?: MeasurementGate,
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
    if (revoked || controller.signal.aborted) return ''
    try {
      if (blocked()) return ''
      const value = JSON.parse(localStorage.getItem(key) || 'null')
      const choice = localStorage.getItem(key + '.choice')
      if (choice === 'declined') return ''
      if (!value && !choice && provider && allowed?.standard?.()) return '#daily'
      if (
        value?.until > Date.now() &&
        typeof value.id === 'string' &&
        value.id !== '#daily' &&
        !blocked()
      )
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
  let ref: string | undefined
  let view = false,
    played = false,
    returning = false,
    visitorId = '',
    session = ''
  let driver: ReturnType<AnalyticsProvider> | undefined
  let life: AbortController | undefined
  function replayGrant(visitor: string) {
    if (!prompt?.replay || visitor === '#daily') return
    try {
      const saved = JSON.parse(localStorage.getItem(key) || 'null')
      if (
        saved?.id === visitor &&
        saved.replayNotice === prompt.replay.url &&
        Number.isFinite(saved.until) &&
        saved.until > Date.now()
      )
        return saved.until as number
    } catch {}
  }
  let replayUntil: number | undefined
  function release() {
    replayUntil = undefined
    life?.abort()
    life = undefined
    try {
      driver?.dispose?.()
    } catch {}
    driver = undefined
  }
  controller.signal.addEventListener('abort', release, { once: true })
  let playing = false
  const send = (event: string, result?: string, extra?: Record<string, string>) => {
    const visitor = read()
    if (!visitor || visitor !== visitorId || !session || (extra && visitor === '#daily')) return
    const daily = visitor === '#daily'
    if (!daily) ref ??= source()
    const properties = {
      ...extra,
      distinct_id: visitor,
      $session_id: session,
      $host: start.hostname,
      $pathname: start.pathname,
      $current_url: start.href,
      $referring_domain: ref,
      ...(daily ? {} : classify(document.referrer, location.href)),
      $referrer: ref === '$direct' ? ref : 'https://' + ref + '/',
      $process_person_profile: false,
      $geoip_disable: true,
      $ip: null,
      site: id,
      ...(project ? { project } : {}),
      ...(event === 'support_click' && support ? { destination: support.destination } : {}),
      returning_browser: returning,
    }
    if (provider) {
      const current = session

      const until = replayGrant(visitor)
      const active = () =>
        !controller.signal.aborted &&
        read() === visitor &&
        current === session &&
        (!until || replayGrant(visitor) === until)
      try {
        if (!driver) {
          replayUntil = until
          life = new AbortController()
          if (until) {
            const signal = life.signal
            let timer: number
            function check() {
              if (signal.aborted) return
              if (!active()) {
                release()
                sync()
                return
              }
              timer = window.setTimeout(
                check,
                Math.max(1, Math.min(2147483647, until! - Date.now())),
              )
            }
            signal.addEventListener('abort', () => window.clearTimeout(timer), { once: true })
            check()
          }
          const shared = { game: id, active, signal: life.signal }
          driver = provider(
            daily
              ? { ...shared, level: 'standard' }
              : {
                  ...shared,
                  level: 'advanced',
                  visitor,
                  session,
                  returning,
                  ...(until ? { replay: true } : {}),
                },
          )
        }
        const {
          distinct_id: ignoredId,
          $session_id: ignoredSession,
          returning_browser: ignoredReturn,
          ...common
        } = properties
        const data = daily
          ? {
              site: id,
              $host: start.hostname,
              $pathname: start.pathname,
              $current_url: start.href,
              ...(project ? { project } : {}),
            }
          : { ...common, returning_browser: returning }
        void Promise.resolve(
          driver.capture({ name: event, properties: { ...data, ...(result ? { result } : {}) } }),
        ).catch(() => {})
      } catch {
        release()
      }
      return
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
      box.checked = !!read() && read() !== '#daily'
      box.disabled = blocked() || !globalThis.crypto?.randomUUID
    }
  }
  const update = (existing: boolean) => {
    const enabled = read()
    if (!enabled || visitorId !== enabled || (driver && replayUntil !== replayGrant(enabled))) {
      ref = undefined
      release()
      playing = false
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
  function choose(yes: boolean, disclosure?: string) {
    revoked = true
    try {
      if (yes && !blocked()) {
        const value = {
          id: crypto.randomUUID(),
          until: Date.now() + 180 * 86400000,
          ...(disclosure && prompt?.replay?.url === disclosure ? { replayNotice: disclosure } : {}),
        }
        if (prompt || allowed?.standard?.()) localStorage.setItem(key + '.choice', 'allowed')
        localStorage.setItem(key, JSON.stringify(value))
      } else {
        localStorage.removeItem(key)
        if (prompt || allowed?.standard?.()) localStorage.setItem(key + '.choice', 'declined')
      }
      revoked = false
    } catch {}
    update(false)
    window.dispatchEvent(new window.Event('game:consent-change'))
    return !revoked && !!read() === yes
  }
  const close =
    prompt?.home && home
      ? home({
          name: prompt.name,
          policyUrl: prompt.home.policyUrl,
          after: prompt.after,
          progressKey: prompt.home.progressKey ?? key + '.invitation',
          startEvent,
          signal: controller.signal,
          undecided: () =>
            !blocked() &&
            !!globalThis.crypto?.randomUUID &&
            !localStorage.getItem(key) &&
            !localStorage.getItem(key + '.choice'),
          ready: () => allowed?.ready?.() ?? !blocked(),
          choose: (yes) => choose(yes),
        })
      : prompt &&
        install?.(prompt, key, startEvent ?? 'game:start', controller.signal, blocked, choose)
  document.addEventListener(
    'change',
    (e) => {
      const box = e.target
      if (!(box instanceof HTMLInputElement) || !box.matches('input[data-game-stats]')) return
      close?.()
      choose(box.checked, box.dataset?.replayNotice)
    },
    options,
  )
  window.addEventListener(
    'storage',
    (e) => {
      if (e.key === key || e.key === key + '.choice' || e.key === null) update(true)
    },
    options,
  )
  window.addEventListener('game:policy-ready', () => update(true), options)
  window.addEventListener('pageshow', () => update(true), options)
  window.addEventListener('game:preferences', () => queueMicrotask(sync), options)
  window.addEventListener(
    startEvent ?? 'game:start',
    () => {
      if (!read()) {
        release()
        return
      }
      if (!view || (played && !rounds)) return
      playing = true
      played = true
      send('game_started')
    },
    options,
  )
  if (milestones)
    window.addEventListener(
      'game:milestone',
      (e) => {
        const detail = (e as CustomEvent).detail
        const name = detail?.name
        if (!milestones.names.includes(name)) return
        const extra: Record<string, string> = {}
        for (const [key, choices] of Object.entries(milestones.fields)) {
          const value = detail?.[key]
          if (choices.includes(value)) extra[key] = value
        }
        send(name, undefined, extra)
      },
      options,
    )
  if (rounds)
    window.addEventListener(
      'game:intermission',
      (e) => {
        if (!playing || !read()) return
        playing = false
        const result = (e as CustomEvent).detail?.result
        send(
          'game_ended',
          typeof result === 'string' &&
            ['win', 'loss', 'draw', 'completed', 'abandoned'].includes(result)
            ? result
            : undefined,
        )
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

export function mountMeasurement(
  config: Omit<DiscoveryConfig, 'host' | 'region' | 'token' | 'posthogJs'> & {
    providerName: string
  },
  provider: AnalyticsProvider,
  allowed?: MeasurementGate,
) {
  if (
    !config.providerName?.trim() ||
    config.providerName.length > 80 ||
    typeof provider !== 'function'
  )
    throw Error('Expected a named provider')
  const input = settings(
    {
      ...config,
      invitation: config.invitation && { ...config.invitation, providerName: config.providerName },
    },
    true,
  )
  return activate(input, aiReferral, invite, mountHomeInvitation, provider, allowed)
}
export function mountDiscovery(config: DiscoveryConfig, allowed?: MeasurementGate) {
  const options = settings(config)
  return activate(
    options,
    aiReferral,
    invite,
    mountHomeInvitation,
    options.posthogJs ? postHogBrowser(options) : undefined,
    allowed,
  )
}

export function discoveryScript(config: DiscoveryConfig, gated = false) {
  const value = JSON.stringify(settings(config)).replaceAll('<', '\\u003c')
  const script =
    '(' +
    activate.toString() +
    ')(' +
    value +
    ', ' +
    aiReferral.toString() +
    ', ' +
    (config.invitation && !config.invitation.home ? invite.toString() : 'undefined') +
    ', ' +
    (config.invitation?.home ? mountHomeInvitation.toString() : 'undefined') +
    ', ' +
    (config.posthogJs
      ? '(' +
        postHogBrowser.toString() +
        ')(' +
        JSON.stringify({ token: config.token, host: settings(config).host }) +
        ')'
      : 'undefined')
  return gated
    ? 'window.gamePrivacy?.connectDiscovery(allowed => ' + script + ', allowed));\n'
    : script + ');\n'
}
