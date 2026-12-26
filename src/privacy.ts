/** Explicit production allowlist. No storage or network access at import time. */
export interface PrivacyOptions {
  id: string
  origins: string[]
  countUrl?: string
  countsByDefault?: boolean
  countKey?: string
  legacyKey?: string
  /** Defaults to game:start. Set false to call start() directly. */
  event?: string | false
  /** Set false to provide your own controls. */
  dialogId?: string | false
  detailText?: string
}

function settings(input: PrivacyOptions) {
  const {
    id,
    origins,
    countUrl,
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
    countUrl: countUrl === undefined ? undefined : https(countUrl).href,
    countsByDefault: countsByDefault === true,
    key,
    statsKey,
    legacyKey,
    event: event ?? 'game:start',
    dialogId: dialogId ?? 'game-privacy',
    detailText,
  }
}

type MountDetails = (enabled: () => boolean) => () => void

// Also emitted as a standalone browser script. Keep all dependencies explicit.
function activate(
  {
    id,
    origins,
    countUrl,
    countsByDefault,
    key,
    statsKey,
    legacyKey,
    event,
    dialogId,
    detailText,
  }: ReturnType<typeof settings>,
  onDisabled?: () => void,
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
  function enabled() {
    if (!live || controller.signal.aborted || failed || blocked()) return false
    try {
      const flag = localStorage.getItem(key)
      if (flag !== null) return flag === 'on'
      if (!countsByDefault) return false
      const old = legacyKey && JSON.parse(localStorage.getItem(legacyKey) ?? 'null')
      if (old?.allow === false && old.until > Date.now()) return false
      const prev = JSON.parse(localStorage.getItem(statsKey) ?? 'null')
      return prev !== false && prev?.allow !== false && prev?.enabled !== false
    } catch {
      return false
    }
  }
  function start() {
    if (!countUrl || !enabled()) return
    try {
      void fetch(countUrl, {
        method: 'POST',
        mode: 'cors',
        credentials: 'omit',
        redirect: 'error',
        referrerPolicy: 'no-referrer',
        keepalive: true,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ game: id, action: 'game_start' }),
      }).catch(() => {})
    } catch {}
  }
  function render() {
    if (!dialog) return
    const on = enabled()
    const main = dialog.querySelector<HTMLInputElement>('input')!
    const detail = dialog.querySelector<HTMLInputElement>('input[data-game-stats]')!
    const more = dialog.querySelector('details')!
    main.checked = on
    main.disabled = blocked() || !live
    dialog.querySelector('.rp-state')!.textContent = on ? 'On' : 'Off'
    more.hidden = !on || !stop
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
    if (!available) onDisabled?.()
    if (!mount || !available) {
      stop?.()
      stop = undefined
    } else if (!stop) stop = mount(enabled)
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
      panel.querySelector('.rp-choice span')!.textContent = countUrl
        ? 'Share play counts'
        : 'Allow analytics'
      panel.querySelector('#rp-extra')!.textContent =
        detailText ?? 'Use a browser ID to measure visits, traffic sources and plays.'
      const main = panel.querySelector('input')!
      const extra = panel.querySelector<HTMLInputElement>('input[data-game-stats]')!
      main.addEventListener('change', () => change(main.checked), options)
      extra.addEventListener(
        'change',
        (e) => {
          if (!enabled() || !stop) {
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
          dialog.querySelector<HTMLInputElement>('input[data-game-stats]')!.checked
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
export function mountPrivacy(config: PrivacyOptions, onDisabled?: () => void) {
  return activate(settings(config), onDisabled)
}
export type Privacy = ReturnType<typeof mountPrivacy>
export function privacyScript(config: PrivacyOptions) {
  const value = JSON.stringify(settings(config)).replaceAll('<', '\\u003c')
  return 'window.gamePrivacy ??= (' + activate.toString() + ')(' + value + ');\n'
}
