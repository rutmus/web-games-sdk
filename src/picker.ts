import { languageFlagSrc, languageName, type LanguageCode } from './flags.js'
import type { I18n } from './i18n.js'

export const automatic: Record<LanguageCode, string> = {
  en: 'Automatic',
  he: 'אוטומטי',
  ar: 'تلقائي',
  es: 'Automático',
  pt: 'Automático',
  fr: 'Automatique',
  de: 'Automatisch',
  it: 'Automatico',
  ru: 'Автоматически',
  ja: '自動',
  ko: '자동',
  zh: '自动',
}

export interface LanguagePopupOptions {
  /** Mount inside the game so its selectors and custom properties apply. */
  parent?: HTMLElement
  className?: string
  /** Return an image source for this exact tag, or undefined to omit its flag. */
  flag?: false | ((locale: string) => string | undefined)
}

interface PageLanguages {
  i18n: I18n
  readonly automatic: boolean
  choose(code: string): boolean
  followBrowser(): void
}

function remember(node: HTMLElement | null, attributes: string[], text = false) {
  const before = attributes.map((key) => [key, node?.getAttribute(key)] as const)
  const children = node && text ? [...node.childNodes] : undefined
  return () => {
    if (!node) return
    if (children) node.replaceChildren(...children)
    for (const [key, value] of before) {
      if (value == null) node.removeAttribute(key)
      else node.setAttribute(key, value)
    }
  }
}

/** The host owns the trigger, theme and game state. The native dialog owns modal interaction. */
export function mountLanguagePopup(
  source: I18n | PageLanguages,
  options: LanguagePopupOptions = {},
) {
  const page = 'i18n' in source ? source : undefined
  const i18n = 'i18n' in source ? source.i18n : source
  const parent = options.parent ?? document.body
  const doc = parent.ownerDocument
  const flag = options.flag ?? languageFlagSrc
  const dialog = doc.createElement('dialog')
  dialog.dataset.languagePopup = ''
  dialog.setAttribute('translate', 'no')
  if (options.className) dialog.className = options.className
  const title = doc.createElement('h2')
  title.dataset.languageTitle = ''
  const list = doc.createElement('div')
  list.dataset.languageList = ''
  const dismiss = doc.createElement('button')
  dismiss.type = 'button'
  dismiss.dataset.languageClose = ''
  // Keep a single hit target across themes, including when the locale changes in place.
  Object.assign(dismiss.style, {
    position: 'absolute',
    top: 'var(--wg-language-close-top, 8px)',
    insetInlineEnd: 'var(--wg-language-close-end, 8px)',
    boxSizing: 'border-box',
    width: '44px',
    height: '44px',
    minWidth: '44px',
    minHeight: '44px',
    padding: '0',
    margin: '0',
    display: 'grid',
    placeItems: 'center',
    zIndex: '3',
    cursor: 'pointer',
  })
  const ns = 'http://www.w3.org/2000/svg'
  const icon = doc.createElementNS(ns, 'svg')
  icon.setAttribute('aria-hidden', 'true')
  icon.setAttribute('focusable', 'false')
  icon.setAttribute('viewBox', '0 0 24 24')
  icon.setAttribute('width', '24')
  icon.setAttribute('height', '24')
  const cross = doc.createElementNS(ns, 'path')
  cross.setAttribute('d', 'M5 5L19 19M19 5L5 19')
  cross.setAttribute('stroke', 'currentColor')
  cross.setAttribute('stroke-width', '3')
  cross.setAttribute('stroke-linecap', 'round')
  icon.append(cross)
  dismiss.append(icon)
  dialog.append(title, list, dismiss)

  let dead = false
  let opener: HTMLElement | null = null
  const buttons = new Map<
    string,
    { button: HTMLButtonElement; check: HTMLElement; name: HTMLElement }
  >()
  const triggers = new Map<HTMLButtonElement, { update(): void; unbind(): void }>()
  for (const tag of page ? ['auto', ...i18n.locales] : i18n.locales) {
    const button = doc.createElement('button')
    button.type = 'button'
    button.dataset.languageOption = tag
    const src = tag !== 'auto' && flag && flag(tag)
    if (src) {
      const image = doc.createElement('img')
      image.dataset.languageFlag = ''
      image.alt = ''
      image.width = 24
      image.height = 16
      image.src = src
      button.append(image)
    }
    const name = doc.createElement('bdi')
    name.dataset.languageName = ''
    if (tag !== 'auto') {
      name.lang = tag
      name.textContent = languageName(tag)
    }
    const check = doc.createElement('span')
    check.dataset.languageCheck = ''
    check.setAttribute('aria-hidden', 'true')
    check.textContent = '✓'
    button.append(name, check)
    button.onclick = () => {
      if (dead || !dialog.open) return
      if (page && tag === 'auto') page.followBrowser()
      else if (!(page ? page.choose(tag) : i18n.setLocale(tag))) return
      close()
    }
    buttons.set(tag, { button, check, name })
    list.append(button)
  }

  const current = () => (page?.automatic ? 'auto' : i18n.locale)
  function refresh() {
    if (dead) return
    dialog.lang = i18n.locale
    dialog.dir = i18n.dir
    title.textContent = i18n.t('language')
    dialog.setAttribute('aria-label', title.textContent)
    dismiss.setAttribute('aria-label', i18n.t('close'))
    for (const [tag, { button, check, name }] of buttons) {
      const selected = tag === current()
      button.setAttribute('aria-pressed', String(selected))
      check.hidden = !selected
      if (tag === 'auto') {
        const label = automatic[i18n.locale as LanguageCode]
        name.textContent = selected ? label + ' · ' + languageName(i18n.locale) : label
      }
    }
    for (const trigger of triggers.values()) trigger.update()
  }
  function open(from?: HTMLElement | null) {
    if (dead || dialog.open) return
    refresh()
    opener = from ?? (doc.activeElement as HTMLElement | null)
    dialog.showModal()
    buttons.get(current())?.button.focus()
  }
  function restoreFocus() {
    if (dialog.open) return
    const target = opener
    opener = null
    if (target?.isConnected) target.focus({ preventScroll: true })
  }
  function close() {
    if (dialog.open) dialog.close()
    restoreFocus()
  }
  dialog.onclose = restoreFocus
  dismiss.onclick = close
  dialog.onkeydown = dialog.onkeyup = (event) => event.stopPropagation()
  dialog.onclick = (event) => {
    if (event.target !== dialog) return
    const box = dialog.getBoundingClientRect()
    if (
      event.clientX < box.left ||
      event.clientX > box.right ||
      event.clientY < box.top ||
      event.clientY > box.bottom
    )
      close()
  }

  /** Connect an existing button. Only the marked slots are filled in. */
  function bind(button: HTMLButtonElement) {
    if (dead) throw Error('Language popup is destroyed')
    const existing = triggers.get(button)
    if (existing) return existing.unbind
    const label = !button.hasAttribute('aria-label') && !button.hasAttribute('aria-labelledby')
    const image = button.querySelector<HTMLImageElement>('img[data-language-flag]')
    const name = button.querySelector<HTMLElement>('[data-language-name]')
    const caption = button.querySelector<HTMLElement>('[data-language-label]')
    const restore = [
      remember(button, label ? ['aria-haspopup', 'aria-label'] : ['aria-haspopup']),
      remember(image, ['src', 'alt', 'hidden']),
      remember(name, ['lang', 'dir'], true),
      remember(caption, [], true),
    ]
    const click = (event: MouseEvent) => {
      event.preventDefault()
      open(button)
    }
    function update() {
      const locale = i18n.locale
      const title = i18n.t('language')
      const native = languageName(locale)
      if (label) button.setAttribute('aria-label', title + ' · ' + native)
      if (caption) caption.textContent = title
      if (name) {
        name.textContent = native
        name.lang = locale
        name.dir = 'auto'
      }
      if (image) {
        const src = flag && flag(locale)
        image.alt = ''
        image.hidden = !src
        if (src) image.src = src
        else image.removeAttribute('src')
      }
    }
    function unbind() {
      if (!triggers.delete(button)) return
      button.removeEventListener('click', click)
      for (const reset of restore) reset()
    }
    button.setAttribute('aria-haspopup', 'dialog')
    button.addEventListener('click', click)
    triggers.set(button, { update, unbind })
    update()
    return unbind
  }

  refresh()
  parent.append(dialog)
  const unsubscribe = i18n.subscribe(refresh)
  return {
    dialog,
    open,
    close,
    bind,
    refresh,
    destroy() {
      if (dead) return
      dead = true
      unsubscribe()
      close()
      for (const trigger of triggers.values()) trigger.unbind()
      for (const { button } of buttons.values()) button.onclick = null
      dialog.onclose = dialog.onkeydown = dialog.onkeyup = dialog.onclick = dismiss.onclick = null
      dialog.remove()
    },
  }
}
