import { createI18n, type SharedDictionary } from './i18n.js'
import { color, localPath } from './options.js'
export type Report = {
  id: string
  message: string
  context: string
} & (
  | { type: 'Feedback'; screen?: never; installed?: never }
  | { type: 'Bug report'; screen: 'portrait' | 'landscape'; installed: boolean }
)
export type Submit = (input: Report) => number | Promise<number>
export interface FeedbackOptions {
  name: string
  icon: string
  submit: Submit
  accent?: string
  panel?: string
  edge?: number
  ink?: string
  font?: string
  headingFont?: string
  headingWeight?: number
}
export function submitTo(path: string): Submit {
  localPath(path)
  return async (input) => {
    const response = await fetch(path, {
      method: 'POST',
      mode: 'same-origin',
      credentials: 'omit',
      referrerPolicy: 'origin',
      redirect: 'error',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
      signal: AbortSignal.timeout(12500),
    })
    if (!response.ok) return response.status
    return (await response.json()).accepted === true ? 200 : 502
  }
}

export function mountFeedback(config: FeedbackOptions, i18n = createI18n().i18n) {
  const { t } = i18n
  let unsubscribe: (() => void) | undefined
  const { name, submit } = config
  const icon = localPath(config.icon),
    accent = color(config.accent ?? '#ffda6c'),
    panel = color(config.panel ?? '#352641'),
    ink = color(config.ink ?? '#24192d')
  let host: HTMLElement | undefined
  let openPanel: ((context: string, running: boolean) => void) | undefined
  function open(context = 'menu', running = false) {
    openPanel ??= makePanel()
    openPanel(context, running)
  }
  const handle = (event: MouseEvent) => {
    if (!(event.target instanceof Element)) return
    const opener = event.target.closest<HTMLButtonElement>('button[data-player-feedback]')
    if (opener && !opener.disabled)
      open(opener.dataset.playerFeedback || 'menu', opener.dataset.clock === 'true')
  }
  document.addEventListener('click', handle)
  function makePanel() {
    host = document.createElement('div')
    host.className = 'ph-no-capture ph-block'
    const root = host.attachShadow({ mode: 'open' })
    // Only static game UI is rendered here. Never interpolate player content.
    root.innerHTML = `
    <style>
      :host{all:initial}
      *{box-sizing:border-box}
      [hidden]{display:none!important}
      dialog{--accent:${accent};color-scheme:dark;position:fixed;margin:auto;
        width:min(410px,calc(100vw - 28px - env(safe-area-inset-left) - env(safe-area-inset-right)));max-width:none;max-height:calc(100dvh - 28px - env(safe-area-inset-top) - env(safe-area-inset-bottom));
        overflow:auto;overscroll-behavior:contain;touch-action:pan-y;
        padding:clamp(16px,5vw,24px);color:#fff;background:${panel};
        border:1px solid color-mix(in srgb,var(--accent) 62%,transparent);border-radius:var(--edge);
        box-shadow:0 9px 0 #070d2073,0 24px 70px #04071880,inset 0 1px #fff2;
        font:600 1rem/1.35 var(--body-font),system-ui;text-align:start;overflow-wrap:anywhere}
      dialog::backdrop{background:rgb(4 9 21/.68);backdrop-filter:blur(4px)}
      header{display:flex;align-items:center;gap:12px;margin-bottom:18px}
      header img{width:48px;height:48px;border-radius:11px;box-shadow:0 2px 5px #0004}
      h2,p{margin:0}
      h2{font:var(--weight) 1.55rem/1.14 var(--heading-font),system-ui;letter-spacing:.01em}
      header p{color:var(--accent);font-size:.94rem;margin-bottom:3px}
      button,textarea{font:inherit;touch-action:manipulation}
      button,label{cursor:pointer}
      button{min-height:44px;appearance:none;color:inherit;border:none;padding:0;background:none}
      #close{align-self:flex-start; width:44px;flex:none;margin-block:-9px 0;margin-inline:auto -9px;font:400 1.8rem/1 system-ui;border-radius:50%}
      #close:hover{background:#ffffff16}
      fieldset{margin:0 0 16px;padding:4px;border:1px solid #ffffff38;background:#06102057;border-radius:12px;display:flex;min-width:0}
      fieldset label{flex:1;min-width:0;position:relative;text-align:center}
      input,legend{position:absolute;width:1px;height:1px;clip-path:inset(50%);overflow:hidden}
      label span{display:flex;padding:3px;justify-content:center;align-items:center;min-height:41px;gap:7px;border-radius:8px;color:#ffffffd9}
      label svg{flex:none;width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}
      input:checked+span{color:var(--accent);background:color-mix(in srgb,var(--accent) 15%,#ffffff06);box-shadow:inset 0 0 0 1px var(--accent)}
      input:focus-visible+span,textarea:focus-visible,button:focus-visible{outline:3px solid #fff;outline-offset:2px}
      textarea{display:block;resize:vertical;width:100%;min-height:6rem;height:clamp(6rem,18dvh,9rem);margin-top:7px;border:1px solid #ffffff58;
        padding:12px;border-radius:9px;color:#fff;background:#0308154d;font:500 1rem/1.4 system-ui,sans-serif;touch-action:pan-y;
        user-select:text;-webkit-user-select:text}
      textarea::placeholder{color:#ffffffa6}
      #note,#timer{font-size:.89rem;color:#ffffffce;margin-top:9px}
      #timer{color:var(--accent)}
      #error{font-size:.94rem;color:#ffccc5;margin-top:10px}
      .action{margin-top:17px;width:100%;background:var(--accent);border-radius:min(var(--edge),12px);box-shadow:0 3px #0004;
        color:${ink};font-weight:800;line-height:1.15;min-height:46px}
      .action:hover{filter:brightness(1.06)}
      .action:disabled{cursor:wait;opacity:.8}
      #received p{font-size:1.1rem}
      @media(max-height:490px){dialog{padding:14px 18px}header,fieldset{margin-bottom:10px}header img{width:40px;height:40px}.action{margin-top:10px}textarea{height:5rem;min-height:4rem}}
      @media(max-width:355px){label svg{display:none}header img{width:38px;height:38px}h2{font-size:1.32rem}}
    </style>
    <dialog aria-labelledby="title" aria-describedby="game">
      <header><img src="${icon}" alt=""><div><p id="game"></p><h2 id="title"></h2></div>
        <button id="close" type="button" aria-label="">×</button></header>
      <form>
        <fieldset><legend></legend>
          <label><input type="radio" name="category" value="Feedback" checked autofocus><span>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 18H4l-1 3V6q0-3 3-3h12q3 0 3 3v9q0 3-3 3H8Z M7 8h10 M7 13h6"/></svg><bdi id="general"></bdi></span></label>
          <label><input type="radio" name="category" value="Bug report"><span>
            <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="6" width="12" height="15" rx="6"/><path d="M8 3l2 3m6-3-2 3M6 11 3 9m3 6H2m5 3-3 3m14-10 3-2m-3 6h4m-5 3 3 3m-14-9h12m-6 0v9"/></svg><bdi id="bug"></bdi></span></label>
        </fieldset>
        <label for="message"></label>
        <textarea id="message" class="ph-no-capture" required maxlength="2000" dir="auto" autocomplete="off" aria-describedby="note error"></textarea>
        <p id="note"></p><p id="timer" hidden></p>
        <p id="error" role="alert" hidden></p>
        <button type="submit" id="send" class="action"></button>
      </form>
      <section id="received" hidden><p role="status"></p><button type="button" id="done" class="action"></button></section>
    </dialog>`
    document.body.append(host)
    const $ = (selector: string) => root.querySelector<HTMLElement>(selector)!
    $('#game').textContent = name
    host.style.setProperty('--body-font', config.font ?? 'system-ui')
    host.style.setProperty('--heading-font', config.headingFont ?? config.font ?? 'system-ui')
    host.style.setProperty('--edge', (config.edge ?? 16) + 'px')
    host.style.setProperty('--weight', String(config.headingWeight ?? 700))
    const dialog = $('dialog') as HTMLDialogElement,
      form = $('form') as HTMLFormElement,
      field = $('textarea') as HTMLTextAreaElement,
      send = $('#send') as HTMLButtonElement,
      error = $('#error')
    let busy = false,
      context = 'menu',
      running = false,
      draft: Report | null = null
    const type = () =>
      (form.elements.namedItem('category') as RadioNodeList).value as Report['type']
    let reason: keyof SharedDictionary | undefined
    function translate() {
      dialog.lang = i18n.locale
      dialog.dir = i18n.dir
      $('#close').setAttribute('aria-label', t('closeFeedback'))
      $('legend').textContent = t('feedbackQuestion')
      $('#general').textContent = t('feedback')
      $('#bug').textContent = t('bugReport')
      $('label[for="message"]').textContent = t('yourMessage')
      $('#timer').textContent = t('gameTimers')
      $('#received p').textContent = t('thanks')
      $('#done').textContent = t('done')
      if (reason) error.textContent = t(reason)
      refresh()
    }
    function refresh() {
      const bug = type() === 'Bug report'
      $('#title').textContent = t(form.hidden ? 'messageSent' : 'sendFeedback')
      field.placeholder = t(bug ? 'bugHint' : 'feedbackHint')
      $('#note').textContent = t(bug ? 'bugPrivacy' : 'feedbackPrivacy')
      send.textContent = t(busy ? 'sending' : bug ? 'sendReport' : 'sendFeedback')
      $('#timer').hidden = !running
    }
    translate()
    unsubscribe = i18n.subscribe(translate)
    function setBusy(value: boolean) {
      busy = value
      ;($('fieldset') as HTMLFieldSetElement).disabled = field.readOnly = send.disabled = busy
      refresh()
    }
    function failed(key: keyof SharedDictionary) {
      reason = key
      error.textContent = t(key)
      error.hidden = false
    }
    form.addEventListener('input', (event) => {
      error.hidden = true
      if (event.target !== field) refresh()
    })
    for (const name of [
      'keydown',
      'keyup',
      'keypress',
      'pointerdown',
      'pointerup',
      'touchstart',
      'touchend',
      'click',
    ]) {
      dialog.addEventListener(name, (e) => e.stopPropagation())
    }
    $('#close').onclick = $('#done').onclick = () => dialog.close()
    form.onsubmit = async (event) => {
      event.preventDefault()
      if (busy) return
      const message = field.value.trim()
      if (!message) {
        failed('emptyMessage')
        field.focus()
        return
      }
      setBusy(true)
      error.hidden = true
      try {
        // Reuse the same IDs on ambiguous network retries. An edit starts a new submission.
        if (!draft || draft.type !== type() || draft.message !== message) {
          draft = {
            id: crypto.randomUUID(),
            message,
            context,
            ...(type() === 'Bug report'
              ? {
                  type: 'Bug report' as const,
                  screen: innerWidth > innerHeight ? ('landscape' as const) : ('portrait' as const),
                  installed:
                    matchMedia('(display-mode: standalone)').matches ||
                    (navigator as Navigator & { standalone?: boolean }).standalone === true,
                }
              : { type: 'Feedback' as const }),
          }
        }
        const result = await submit(draft)
        if (result !== 200) {
          failed(result === 429 ? 'tryLater' : 'sendFailed')
          return
        }
        draft = null
        form.reset()
        form.hidden = true
        $('#received').hidden = false
        if (dialog.open) $('#done').focus({ preventScroll: true })
      } catch {
        failed('offlineError')
      } finally {
        setBusy(false)
      }
    }
    return (source: string, clock: boolean) => {
      if (dialog.open) return
      if (!busy && !field.value.trim()) {
        context = source
        draft = null
        error.hidden = true
      }
      running = clock
      if (form.hidden) {
        form.hidden = false
        $('#received').hidden = true
      }
      refresh()
      dialog.showModal()
      if (!busy) $('input:checked').focus({ preventScroll: true })
    }
  }

  return {
    open,
    destroy() {
      unsubscribe?.()
      unsubscribe = undefined
      document.removeEventListener('click', handle)
      host?.shadowRoot?.querySelector('dialog')?.close()
      host?.remove()
      openPanel = undefined
    },
  }
}
