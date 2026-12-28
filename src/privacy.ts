import { replayDisclosure } from './replay.js'
import type { CounterProvider, AnalyticsPolicy } from './providers.js'
export type MeasurementGate = (() => boolean) & { standard?: () => boolean; ready?: () => boolean }
/** Explicit production allowlist. No storage or network access at import time. */
export interface PrivacyOptions {
  id: string
  origins: string[]
  countUrl?: string
  /** Optional HTTPS endpoint returning {level:"basic"|"standard"|"off"}. Unknown fails closed. */
  policyUrl?: string
  /** Also count game:intermission once per accepted start. */
  outcomes?: boolean
  /** Expand options and expose separate consent before any regional default. */
  simple?: boolean
  countsByDefault?: boolean
  countKey?: string
  legacyKey?: string
  /** Defaults to game:start. Set false to call start() directly. */
  event?: string | false
  /** Set false to provide your own controls. */
  dialogId?: string | false
  detailText?: string
  replayNotice?: string
  providerName?: string
}

function settings(input: PrivacyOptions) {
  const {
    id,
    origins,
    countUrl,
    policyUrl,
    outcomes,
    simple,
    countsByDefault,
    countKey,
    legacyKey,
    event,
    dialogId,
    detailText,
  } = input
  if (typeof id !== 'string' || !/^[a-z0-9-]+$/.test(id)) throw Error('Invalid game id')
  if (!Array.isArray(origins) || !origins.length) throw Error('Specify allowed production origins')
  function https(url: string) {
    const u = new URL(url)
    if (u.protocol !== 'https:' || u.username || u.password || /[?#]/.test(u.href))
      throw Error('Expected public HTTPS URL')
    return u
  }
  const allowed = origins.map((origin) => {
    const u = https(origin)
    if (u.pathname !== '/') throw Error('Expected a production origin')
    return u.origin
  })
  for (const key of [
    countKey,
    legacyKey,
    event === false ? undefined : event,
    dialogId === false ? undefined : dialogId,
  ]) {
    if (key !== undefined && (typeof key !== 'string' || !/^[a-zA-Z0-9_.:-]+$/.test(key)))
      throw Error('Expected a valid storage key, event or dialog id')
  }
  const statsKey = 'game.stats.' + id + '.v1'
  const key = countKey ?? 'game.counts.' + id + '.v1'
  if (key === legacyKey || statsKey === key || statsKey === legacyKey)
    throw Error('Use separate privacy storage keys')
  if (detailText !== undefined && typeof detailText !== 'string')
    throw Error('Expected detailed analytics text')
  return {
    id,
    origins: allowed,
    policyUrl: policyUrl === undefined ? undefined : https(policyUrl).href,
    simple: simple === true,
    outcomes: outcomes === true,
    countUrl: countUrl === undefined ? undefined : https(countUrl).href,
    countsByDefault: countsByDefault === true,
    key,
    statsKey,
    legacyKey,
    event: event ?? 'game:start',
    dialogId: dialogId ?? 'game-privacy',
    detailText,
    replay: replayDisclosure(input.replayNotice),
    providerName: input.providerName ?? 'PostHog',
  }
}

type MountDetails = (enabled: MeasurementGate) => () => void

// Also emitted as a standalone browser script. Keep all dependencies explicit.
function activate(
  {
    id,
    origins,
    countUrl,
    policyUrl,
    outcomes,
    simple,
    countsByDefault,
    key,
    statsKey,
    legacyKey,
    event,
    dialogId,
    detailText,
    replay,
    providerName,
  }: ReturnType<typeof settings>,
  onDisabled?: () => void,
  counter?: CounterProvider,
) {
  const live = origins.includes(location.origin)
  const controller = new AbortController()
  const options = { signal: controller.signal }
  const blocked = () =>
    ['1', 'yes'].includes(navigator.doNotTrack ?? '') ||
    (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true
  let failed = false
  let mount: MountDetails | undefined, stop: (() => void) | undefined
  let dialog: HTMLDialogElement | undefined
  let policy: AnalyticsPolicy = policyUrl || !countsByDefault ? 'off' : 'basic'
  let counting = false
  function eligible() {
    if (!live || controller.signal.aborted || failed || blocked()) return false
    try {
      const flag = localStorage.getItem(key)
      if (flag !== null) return flag === 'on'
      const old = legacyKey && JSON.parse(localStorage.getItem(legacyKey) ?? 'null')
      if (old?.allow === false && old.until > Date.now()) return false
      const prev = JSON.parse(localStorage.getItem(statsKey) ?? 'null')
      return prev !== false && prev?.allow !== false && prev?.enabled !== false
    } catch {
      return false
    }
  }
  function enabled() {
    if (!eligible()) return false
    try {
      if (localStorage.getItem(key) === 'on' || policy !== 'off') return true
      if (!policyUrl) return false
      const old = JSON.parse(localStorage.getItem(statsKey) ?? 'null')
      return (
        typeof old?.id === 'string' &&
        !!old.id &&
        old.until > Date.now() &&
        localStorage.getItem(statsKey + '.choice') !== 'declined'
      )
    } catch {
      return false
    }
  }
  const gate: MeasurementGate = Object.assign(() => (policyUrl ? eligible() : enabled()), {
    ready: enabled,
    standard: () => policy === 'standard' && enabled(),
  })
  function report(action: string) {
    if (!enabled()) return
    if (counter) {
      try {
        void Promise.resolve(counter({ game: id, action })).catch(() => {})
      } catch {}
      return
    }
    if (!countUrl) return
    try {
      void fetch(countUrl, {
        method: 'POST',
        mode: 'cors',
        credentials: 'omit',
        redirect: 'error',
        referrerPolicy: 'no-referrer',
        keepalive: true,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ game: id, action }),
      }).catch(() => {})
    } catch {}
  }
  function start() {
    counting = enabled()
    if (counting) report('game_start')
  }
  if (outcomes)
    window.addEventListener(
      'game:intermission',
      (e) => {
        if (!counting) return
        counting = false
        const result = (e as CustomEvent).detail?.result
        report(
          typeof result === 'string' &&
            ['win', 'loss', 'draw', 'completed', 'abandoned'].includes(result)
            ? 'game_' + result
            : 'game_end',
        )
      },
      options,
    )
  function render() {
    if (!dialog) return
    const on = enabled()
    const main = dialog.querySelector<HTMLInputElement>('input')!
    const detail = dialog.querySelector<HTMLInputElement>('input[data-game-stats]')!
    const more = dialog.querySelector('details')!
    if (replay) {
      const lang = (dialog.lang || document.documentElement.lang || navigator.language || 'en')
        .split('-')[0]!
        .toLowerCase()
      const [message, policy, legacy] = replay.words[lang] ?? replay.words.en!
      let old = false
      try {
        const saved = JSON.parse(localStorage.getItem(statsKey) || 'null')
        old = saved?.until > Date.now() && saved.replayNotice !== replay.url
      } catch {}
      dialog.querySelector('#rp-disclosure')!.textContent = old
        ? legacy
        : message.replaceAll('PostHog', () => providerName)
      dialog.querySelector('#rp-policy')!.textContent = policy
      if (old) delete detail.dataset.replayNotice
      else detail.dataset.replayNotice = replay.url
    }
    main.checked = on
    main.disabled = blocked() || !live
    dialog.querySelector('.rp-state')!.textContent = on ? 'On' : 'Off'
    more.hidden = !stop || (!on && !simple)
    if (simple && !more.hidden) more.open = true
    if (more.hidden) {
      more.open = false
      detail.checked = false
    }
    dialog.querySelector('#rp-note')!.textContent = !live
      ? 'Sharing is unavailable on this site.'
      : blocked()
        ? 'Your browser has blocked analytics.'
        : failed
          ? 'Couldn’t save your choice. Sharing is off for this visit.'
          : simple && countUrl
            ? (outcomes
                ? 'Share game starts and results without a player ID.'
                : 'Share game starts without a player ID.') +
              (policy === 'standard'
                ? ' Daily visit measurement is enabled unless you decline.'
                : '')
            : !on
              ? 'Analytics are off for this site in this browser.'
              : detail.checked
                ? 'Detailed analytics are also on. Turn sharing off to stop both.'
                : countUrl
                  ? 'Count game starts without a player ID. This setting applies to this game in this browser.'
                  : 'Detailed analytics require a separate opt-in.'
  }
  function sync() {
    const available = enabled()
    if (!available) {
      counting = false
      onDisabled?.()
    }
    if (!mount || !gate()) {
      stop?.()
      stop = undefined
    } else if (!stop) stop = mount(gate)
    render()
  }
  function connectDiscovery(next: MountDetails) {
    if (controller.signal.aborted) return () => {}
    stop?.()
    stop = undefined
    const current: MountDetails = (gate) => next(gate)
    mount = current
    sync()
    return () => {
      if (mount === current) {
        mount = undefined
        sync()
      }
    }
  }
  function change(value: boolean) {
    if (controller.signal.aborted || !live || (value && blocked())) return
    const allow = value === true
    try {
      // A fresh opt-in to play counts cannot revive a previous detailed id.
      if (!allow || !enabled()) localStorage.removeItem(statsKey)
      localStorage.setItem(key, allow ? 'on' : 'off')
      if (!allow) localStorage.setItem(statsKey + '.choice', 'declined')
      failed = false
    } catch {
      failed = true
    }
    sync()
  }
  function open() {
    if (controller.signal.aborted || !dialogId) return
    if (!dialog) {
      const panel = document.createElement('dialog')
      dialog = panel
      panel.id = dialogId
      panel.setAttribute('aria-labelledby', 'rp-title')
      panel.innerHTML =
        '<div class="rp-top"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2 4 5v6q0 7 8 11 8-4 8-11V5zM8.5 11.5l2.5 2.6 4.8-5"/></svg><h2 id="rp-title">Privacy</h2><button type="button" aria-label="Close privacy settings" autofocus><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M6 18 18 6"/></svg></button></div>' +
        '<label class="rp-choice"><span></span><span class="rp-state" aria-hidden="true"></span><input type="checkbox" role="switch" aria-describedby="rp-note" autocomplete="off"></label><p id="rp-note" role="status"></p>' +
        '<details><summary>More options</summary><label class="rp-choice"><span>Detailed analytics</span><input data-game-stats type="checkbox" role="switch" aria-describedby="rp-extra" autocomplete="off"></label><p id="rp-extra"></p></details>'
      if (simple) {
        const summary = panel.querySelector('summary')!
        summary.hidden = true
        summary.style.display = 'none'
      }
      panel.querySelector('.rp-choice span')!.textContent = countUrl
        ? 'Share play counts'
        : 'Allow analytics'
      panel.querySelector('#rp-extra')!.textContent =
        detailText ?? 'Use a browser ID to measure visits, traffic sources and plays.'
      const main = panel.querySelector('input')!
      const extra = panel.querySelector<HTMLInputElement>('input[data-game-stats]')!
      if (replay) {
        const details = panel.querySelector('details')!
        const disclosure = document.createElement('p')
        disclosure.id = 'rp-disclosure'
        const link = document.createElement('a')
        link.href = replay.url
        link.id = 'rp-policy'
        link.target = '_blank'
        link.rel = 'noopener noreferrer'
        link.style.cssText =
          'color:inherit;text-decoration:underline;display:inline-block;padding:6px 0'
        panel.querySelector<HTMLElement>('#rp-extra')!.hidden = true
        extra.setAttribute('aria-describedby', 'rp-disclosure')
        details.append(disclosure)
        panel.append(link)
      }
      main.addEventListener('change', () => change(main.checked), options)
      extra.addEventListener(
        'change',
        (e) => {
          if (!gate() || !stop) {
            e.stopPropagation()
            sync()
            return
          }
          const checked = extra.checked
          // The discovery adapter receives this change when it bubbles to document.
          queueMicrotask(() => {
            render()
            if (extra.checked !== checked)
              panel.querySelector('#rp-note')!.textContent =
                'Couldn’t save detailed analytics preferences.'
          })
        },
        options,
      )
      panel.querySelector('button')!.addEventListener('click', () => panel.close(), options)
      panel.addEventListener(
        'click',
        (e) => {
          e.stopPropagation()
          if (e.target !== panel) return
          const r = panel.getBoundingClientRect()
          if (
            e.clientX < r.left ||
            e.clientX > r.right ||
            e.clientY < r.top ||
            e.clientY > r.bottom
          )
            panel.close()
        },
        options,
      )
      for (const type of ['keydown', 'keyup', 'pointerdown', 'pointerup', 'touchstart', 'touchend'])
        panel.addEventListener(type, (e) => e.stopPropagation(), options)
      document.body.append(panel)
    }
    sync()
    window.dispatchEvent(new Event('game:preferences'))
    queueMicrotask(() => {
      render()
      if (dialog)
        dialog.querySelector('details')!.open =
          simple || dialog.querySelector<HTMLInputElement>('input[data-game-stats]')!.checked
    })
    if (!dialog.open) dialog.showModal()
  }
  if (dialogId)
    document.addEventListener(
      'click',
      (e) => {
        if (e.target instanceof Element && e.target.closest('[data-open-privacy]')) {
          e.preventDefault()
          open()
        }
      },
      options,
    )
  if (event) window.addEventListener(event, start, options)
  window.addEventListener(
    'storage',
    (e) => {
      if (e.key === null || e.key === key || e.key === legacyKey || e.key === statsKey) {
        sync()
        queueMicrotask(render)
      }
    },
    options,
  )
  window.addEventListener('pageshow', sync, options)
  window.addEventListener('game:consent-change', sync, options)
  if (policyUrl && eligible()) {
    try {
      void fetch(policyUrl, {
        method: 'GET',
        mode: 'cors',
        credentials: 'omit',
        cache: 'no-store',
        referrerPolicy: 'no-referrer',
        redirect: 'error',
        signal: controller.signal,
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (!eligible()) return
          if (data?.level === 'basic' || data?.level === 'standard') {
            policy = data.level
            sync()
            window.dispatchEvent(new window.Event('game:policy-ready'))
          }
        })
        .catch(() => {})
    } catch {}
  }
  return {
    enabled,
    start,
    change,
    open,
    connectDiscovery,
    destroy() {
      controller.abort()
      mount = undefined
      stop?.()
      stop = undefined
      dialog?.remove()
      dialog = undefined
    },
  }
}
export function mountPrivacy(
  config: PrivacyOptions,
  onDisabled?: () => void,
  counter?: CounterProvider,
) {
  return activate(settings(config), onDisabled, counter)
}
export type Privacy = ReturnType<typeof mountPrivacy>
export function privacyScript(config: PrivacyOptions) {
  const value = JSON.stringify(settings(config)).replaceAll('<', '\\u003c')
  return 'window.gamePrivacy ??= (' + activate.toString() + ')(' + value + ');\n'
}
