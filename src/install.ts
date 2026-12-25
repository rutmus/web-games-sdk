import { createI18n } from './i18n.js'
import { installOptions, type InstallOptions } from './options.js'
interface InstallEvent extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export function mountInstaller(options: InstallOptions, i18n = createI18n().i18n) {
  const { t } = i18n
  const { name, icon, accent, panel, worker } = installOptions(options)
  const nav = navigator as Navigator & { install?(): Promise<void>; standalone?: boolean }
  let disposed = false,
    container: HTMLElement | undefined
  const standalone = matchMedia(
    '(display-mode: standalone), (display-mode: window-controls-overlay)',
  )
  const inApp = () => standalone.matches || nav.standalone === true
  const ua = nav.userAgent
  const apple = /iPhone|iP[ao]d/.test(ua) || (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1)
  let deferred: InstallEvent | null = null,
    dialog: HTMLDialogElement | undefined,
    busy = false,
    installed = false,
    canUseAPI = typeof nav.install === 'function'
  function sync() {
    if (disposed) return
    document.documentElement.classList.toggle('game-installed', installed || inApp())
    if (installed || inApp()) dialog?.close()
  }
  function done() {
    installed = true
    deferred = null
    sync()
  }
  window.addEventListener('appinstalled', done)
  standalone.addEventListener?.('change', sync)
  const capture = (event: Event) => {
    event.preventDefault()
    deferred = event as InstallEvent
    if (dialog?.open) refresh()
  }
  window.addEventListener('beforeinstallprompt', capture)
  const ready = () => !!deferred || canUseAPI
  async function install() {
    if (disposed || busy || installed || inApp()) return
    if (!ready()) return show()
    busy = true
    const prompt = deferred
    deferred = null
    try {
      if (prompt) {
        await prompt.prompt()
        if ((await prompt.userChoice).outcome === 'accepted') done()
        else dialog?.close()
      } else {
        await nav.install!()
        done()
      }
    } catch (error) {
      if (!prompt) canUseAPI = false
      if (error instanceof Error && error.name === 'AbortError') dialog?.close()
      else show()
    } finally {
      busy = false
    }
  }
  function instructions() {
    if (apple) return t('installIos')
    if (/Android/.test(ua)) return t('installAndroid')
    if (/Macintosh/.test(ua) && /Safari/.test(ua) && !/Chrome|Chromium|Edg/.test(ua))
      return t('installMac')
    return t('installDesktop')
  }
  function refresh() {
    if (!dialog) return
    dialog.lang = i18n.locale
    dialog.dir = i18n.dir
    const root = dialog.getRootNode() as ShadowRoot
    root.querySelector('h2')!.textContent = t('installTitle', { name })
    root.querySelector('p')!.textContent = ready() ? t('installReady') : instructions()
    const action = root.querySelector('button')!
    const dismiss = root.querySelector<HTMLButtonElement>('button+button')!
    dismiss.hidden = !ready()
    dismiss.textContent = t('continueToGame')
    action.textContent = ready() ? t('install') : t('gotIt')
    action.onclick = () => (ready() ? install() : dialog?.close())
  }
  function show() {
    if (disposed || installed || inApp()) return
    if (!dialog) {
      const host = (container = document.createElement('div'))
      const root = host.attachShadow({ mode: 'open' })
      root.innerHTML = `
        <style>
          dialog {box-sizing:border-box;max-width:calc(100vw - 32px);width:350px;max-height:88dvh;margin:auto;
            background:${panel};color:white;padding:26px 22px 18px;border:1px solid ${accent}88;border-radius:23px;
            font:16px/1.5 system-ui,sans-serif;text-align:center;box-shadow:0 24px 72px #0007}
          dialog::backdrop {background:#050b18b8;backdrop-filter:blur(5px)}
          img {border-radius:20px;box-shadow:0 4px 12px #0005}
          h2 {font-size:21px;line-height:1.22;margin:12px 0 9px}
          p {margin:0 0 20px;color:#ffffffdf}
          button {cursor:pointer;color:#101923;background:${accent};font:inherit;font-weight:700;min-height:46px;
            width:100%;border:0;border-radius:13px}
          button+button {background:transparent;color:#fff;margin-top:4px}
          button:focus-visible {outline:2px solid white;outline-offset:2px}
          @media(max-height:420px){img{display:none}dialog{padding:12px 20px}h2{margin-top:0}}
        </style>
        <dialog aria-labelledby="heading" aria-describedby="help">
          <img width="82" height="82" alt="" src="${icon}">
          <h2 id="heading"></h2><p id="help" aria-live="polite"></p>
          <button type="button"></button><button type="button"></button>
        </dialog>`
      dialog = root.querySelector('dialog')!
      root.querySelector<HTMLButtonElement>('button+button')!.onclick = () => dialog?.close()
      dialog.addEventListener('keydown', (e) => e.stopPropagation())
      dialog.addEventListener('click', (e) => {
        if (!dialog || e.target !== dialog) return
        const b = dialog.getBoundingClientRect()
        if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom)
          dialog?.close()
      })
      document.body.append(host)
    }
    refresh()
    if (!dialog.open) dialog.showModal()
  }
  const clicked = (event: MouseEvent) => {
    if (event.target instanceof Element && event.target.closest('[data-install-game]'))
      void install()
  }
  function checkInstallLink() {
    if (disposed) return
    const url = new URL(location.href)
    const hash = options.installHash === true && url.hash === '#install'
    const query = url.searchParams.get('install') === '1'
    if (!hash && !query) return
    if (query) url.searchParams.delete('install')
    if (hash) url.hash = ''
    history.replaceState(history.state, '', url)
    show()
  }
  function init() {
    sync()
    document.addEventListener('click', clicked)
    // React StrictMode can dispose and remount the provider in the same task.
    // Only a surviving listener may consume a one-shot installation link.
    if (options.installHash === true) window.addEventListener('hashchange', checkInstallLink)
    queueMicrotask(checkInstallLink)
    if (worker && 'serviceWorker' in navigator && window.isSecureContext) {
      nav.serviceWorker.register(worker).catch(() => {})
    }
  }
  if (document.readyState === 'loading')
    document.addEventListener('DOMContentLoaded', init, { once: true })
  else init()

  const unsubscribe = i18n.subscribe(refresh)
  return {
    install,
    destroy() {
      unsubscribe()
      disposed = true
      window.removeEventListener('hashchange', checkInstallLink)
      window.removeEventListener('appinstalled', done)
      standalone.removeEventListener?.('change', sync)
      window.removeEventListener('beforeinstallprompt', capture)
      document.removeEventListener('DOMContentLoaded', init)
      document.removeEventListener('click', clicked)
      document.documentElement.classList.remove('game-installed')
      dialog?.close()
      container?.remove()
      deferred = null
    },
  }
}
