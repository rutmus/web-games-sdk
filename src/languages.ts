import { checkPath, compileCatalog, normalize, type Catalog } from './catalog.js'
export { checkPath as validateCatalogPath, compileCatalog, type Catalog } from './catalog.js'
import { controls } from './controls.js'
import { createI18n, type I18n } from './i18n.js'
import { createStorage, type StorageBackend } from './services.js'
import * as packs from './locales.js'
import { languageNames, type LanguageCode } from './flags.js'
import { automatic, mountLanguagePopup, type LanguagePopupOptions } from './picker.js'
export * from './flags.js'
export { mountLanguagePopup, type LanguagePopupOptions } from './picker.js'
export type Labels = Readonly<Record<string, Readonly<Partial<Record<LanguageCode, string>>>>>
const codes = Object.keys(languageNames) as LanguageCode[]
const pageKey = Symbol.for('web-games-sdk.page-language')
const trigger = 'button[data-game-language-trigger]'
const ignore =
  trigger +
  ', ' +
  '[data-language-control], script, style, pre, code, svg, canvas, option, [dir=auto], [data-player-name], [contenteditable], [translate="no"], [data-game-language], [data-language-ignore]'
type LangPage = Document & { [pageKey]?: I18n }
export interface LanguageOptions {
  id: string
  labels?: Labels
  /** Customize the optional game-owned language trigger and dialog. */
  popup?: LanguagePopupOptions
  /** Local path such as /locales/{lang}.json. English uses the original text. */
  catalog?: string
  storage?: StorageBackend
  /** Restrict translation to dedicated containers. The picker can live outside them. */
  scope?: string
  /** Wait for a game:hydrated event before updating server-rendered markup. */
  hydrate?: boolean
}

export function validateLabels(labels: Labels) {
  if (!labels || typeof labels !== 'object' || Array.isArray(labels))
    throw TypeError('Expected a dictionary of labels')
  for (const [source, table] of Object.entries(labels)) {
    if (!source.trim() || !table || typeof table !== 'object' || Array.isArray(table))
      throw TypeError('Invalid label: ' + source)
    for (const [code, value] of Object.entries(table)) {
      if (!Object.hasOwn(languageNames, code) || typeof value !== 'string' || !value.trim())
        throw TypeError('Invalid ' + code + ' translation: ' + source)
    }
  }
}

/** Opt-in, document-scoped language adapter. It never replaces a control or writes HTML. */
export function mountLanguages({
  id,
  storage,
  labels = {},
  popup,
  catalog,
  scope,
  hydrate = false,
}: LanguageOptions) {
  validateLabels(labels)
  if (catalog !== undefined) checkPath(catalog)
  const doc: LangPage = document
  if (doc[pageKey]) throw Error('A language controller is already mounted on this page')
  if (scope) doc.querySelector(scope)
  // An option without an explicit value uses the displayed label as submitted form data.
  const protectedNodes = catalog ? ignore.replace(' option,', ' option:not([value]),') : ignore
  const root = doc.documentElement
  const state = createStorage(id, storage)
  const { i18n, restore, detect } = createI18n(
    { locale: 'auto', persist: true, messages: packs },
    state,
  )
  restore()
  let manual = codes.includes(state.load('sdk.locale', '') as LanguageCode)
  const originals = { lang: root.getAttribute('lang'), dir: root.getAttribute('dir') }
  const dictionary = new Map<string, string>()
  const sources = new WeakMap<Node, Map<string, { input: string; output: string }>>()
  const pickers = new Map<Element, { select: HTMLSelectElement; caption: HTMLElement }>()
  const triggers = new Map<Element, () => void>()
  let modal: ReturnType<typeof mountLanguagePopup> | undefined
  function getPopup() {
    return (modal ??= mountLanguagePopup(page, popup))
  }
  function connect(el: Element) {
    if (dead || triggers.has(el)) return
    triggers.set(el, getPopup().bind(el as HTMLButtonElement))
  }
  let dead = false
  let ready = !hydrate || root.hasAttribute('data-game-hydrated')
  function onReady() {
    ready = true
    refresh()
  }
  const loaded = new Map<string, Catalog>()
  const requests = new Set<string>()
  let resolveText: (key: string) => string | undefined = (k) => dictionary.get(k)
  function text(input: string) {
    if (!dictionary.size || !input || input.length > 1600) return input
    return resolveText(normalize(input)) ?? input
  }
  function loadCatalog(lang: string, path: string) {
    if (requests.has(lang)) return
    requests.add(lang)
    void (async () => {
      try {
        const response = await window.fetch(path.replace('{lang}', lang), {
          credentials: 'omit',
          redirect: 'error',
        })
        if (!response.ok) throw Error('Catalog unavailable')
        const data = (await response.json()) as Catalog
        if (dead) return
        compileCatalog(data, dictionary)
        loaded.set(lang, data)
        if (i18n.locale === lang) refresh()
      } catch {
        if (!dead)
          doc.dispatchEvent(new window.CustomEvent('game:catalog-error', { detail: { lang } }))
      } finally {
        requests.delete(lang)
      }
    })()
  }
  function collect() {
    resolveText = (k) => dictionary.get(k)
    dictionary.clear()
    const lang = i18n.locale as LanguageCode
    if (lang === 'en' || dead) return
    for (const [k, english] of Object.entries(packs.en)) {
      if (!english.includes('{')) dictionary.set(english.toLowerCase(), i18n.t(k))
    }
    for (const [text, table] of Object.entries({ ...controls, ...labels } as Labels)) {
      dictionary.set(text.trim().toLowerCase(), table[lang] ?? text)
    }
    if (catalog) {
      const pack = loaded.get(lang)
      if (pack) resolveText = compileCatalog(pack, dictionary)
      else loadCatalog(lang, catalog)
    }
  }
  function rewrite(node: Node, field: string, read: string, write: (v: string) => void) {
    const history = sources.get(node)
    const prior = history?.get(field)
    const input = prior?.output === read ? prior.input : read
    if (!input || (!prior && !dictionary.size)) return
    const raw = input.trim()
    if (!raw || raw.length > 1600 || (!prior && !/[^\d\s.,:+/%-]/u.test(raw))) return
    const replacement = dictionary.size ? resolveText(normalize(raw)) : undefined
    if (!prior && !replacement) return
    const output = replacement ? input.replace(raw, () => replacement) : input
    if (output === input) history?.delete(field)
    else {
      const map = history ?? new Map()
      map.set(field, { input, output })
      if (!history) sources.set(node, map)
    }
    if (output !== read) write(output)
  }
  function picker(el: Element) {
    let control = pickers.get(el)
    if (dead) {
      if (control) control.select.parentElement?.remove()
      return
    }
    if (!control) {
      const select = doc.createElement('select')
      const caption = doc.createElement('span')
      caption.setAttribute('aria-hidden', 'true')
      caption.dir = 'ltr'
      caption.style.cssText =
        'display:inline-flex;align-items:center;gap:5px;line-height:1;font:600 12px system-ui,sans-serif;letter-spacing:.02em;pointer-events:none;color:inherit'
      const svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg')
      svg.setAttribute('viewBox', '0 0 24 24')
      svg.setAttribute('width', '16')
      svg.setAttribute('height', '16')
      svg.setAttribute(
        'style',
        'display:block;width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:1.7',
      )
      const path = doc.createElementNS(svg.namespaceURI, 'path')
      path.setAttribute(
        'd',
        'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M2 12h20M12 2C6 7 6 17 12 22C18 17 18 7 12 2Z',
      )
      svg.append(path)
      caption.append(svg, doc.createTextNode(''))
      const wrap = doc.createElement('span')
      wrap.setAttribute('data-language-control', '')
      wrap.style.cssText =
        'display:inline-flex;position:relative;align-items:center;justify-content:center;vertical-align:middle;min-height:36px;min-width:54px;box-sizing:border-box;border:1px solid currentColor;border-radius:12px;background:var(--game-language-bg,transparent);color:var(--game-language-ink,inherit);padding:0 7px;line-height:1;pointer-events:auto'
      select.style.cssText =
        'position:absolute;inset:0;margin:0;width:100%;height:100%;min-width:0;opacity:0;cursor:pointer;font-size:16px;pointer-events:auto'
      select.onfocus = () => {
        wrap.style.outline = '2px solid currentColor'
        wrap.style.outlineOffset = '2px'
      }
      select.onblur = () => {
        wrap.style.outline = ''
      }
      select.onkeydown = (e) => e.stopPropagation()
      select.onchange = () => {
        if (select.value) choose(select.value)
        else followBrowser()
      }
      for (const code of ['', ...codes]) {
        const option = doc.createElement('option')
        option.value = code
        if (code) {
          option.lang = code
          option.dir = 'auto'
          option.textContent = languageNames[code as LanguageCode]
        }
        select.append(option)
      }
      wrap.append(caption, select)
      el.append(wrap)
      control = { select, caption }
      pickers.set(el, control)
    }
    const lang = i18n.locale as LanguageCode
    const { select, caption } = control
    select.setAttribute('aria-label', i18n.t('language'))
    select.title = i18n.t('language') + ' · ' + languageNames[lang]
    select.options[0]!.textContent = automatic[lang] + ' · ' + languageNames[lang]
    select.value = manual ? lang : ''
    caption.lastChild!.nodeValue = lang.toUpperCase()
  }
  function localize(node: Node) {
    if (node.nodeType === 1) {
      const el = node as Element
      if (el.matches('[data-game-language]')) {
        picker(el)
        return
      }
      if (el.matches(protectedNodes)) return
      if (!scope || el.closest(scope)) {
        for (const attr of ['aria-label', 'title', 'alt', 'placeholder']) {
          const v = el.getAttribute(attr)
          if (v) rewrite(el, attr, v, (out) => el.setAttribute(attr, out))
        }
      }
      if (el.matches('textarea,input')) return
    } else if (node.nodeType === 3) {
      if (node.parentElement?.matches('textarea,input')) return
      if (node.nodeValue && (!scope || node.parentElement?.closest(scope)))
        rewrite(node, 'text', node.nodeValue, (out) => {
          node.nodeValue = out
        })
      return
    }
    for (const child of node.childNodes) localize(child)
  }
  const observer = new MutationObserver((records) => {
    for (const target of pickers.keys()) if (!target.isConnected) pickers.delete(target)
    for (const [el, unbind] of triggers) {
      if (!el.isConnected) {
        unbind()
        triggers.delete(el)
      }
    }
    for (const change of records) {
      if (!change.target.isConnected) continue
      const el =
        change.target.nodeType === 1 ? (change.target as Element) : change.target.parentElement
      if (
        change.type === 'childList' &&
        !dictionary.size &&
        ![...change.addedNodes].some((n) => n.nodeType === 1)
      )
        continue
      if (change.type === 'childList') {
        for (const node of change.addedNodes) {
          if (node.nodeType !== 1 || !node.isConnected) continue
          const added = node as Element
          if (added.matches(trigger)) connect(added)
          for (const button of added.querySelectorAll(trigger)) connect(button)
        }
      }
      if (!el || el.closest(protectedNodes)) continue
      if (
        change.type === 'characterData' &&
        !sources.has(change.target) &&
        !/[a-zA-Z]/.test(change.target.nodeValue ?? '')
      )
        continue
      if (change.type === 'childList') {
        for (const node of change.addedNodes) {
          if (dictionary.size) localize(node)
          else if (node.nodeType === 1) {
            const added = node as Element
            if (added.matches('[data-game-language]')) picker(added)
            for (const p of added.querySelectorAll('[data-game-language]')) picker(p)
          }
        }
      } else if (change.type === 'attributes') {
        const key = change.attributeName!
        const v = el.getAttribute(key)
        if (v && (!scope || el.closest(scope)))
          rewrite(el, key, v, (out) => el.setAttribute(key, out))
      } else localize(change.target)
    }
  })
  function refresh() {
    if (!ready) return
    observer.disconnect()
    const previous = dictionary.size
    collect()
    if (!dead) {
      root.lang = i18n.locale
      root.dir = i18n.dir
      for (const el of doc.querySelectorAll(trigger)) connect(el)
    }
    if (previous || dictionary.size) localize(doc.body)
    else for (const el of doc.querySelectorAll('[data-game-language]')) picker(el)
    if (!dead)
      observer.observe(doc.body, {
        childList: true,
        subtree: true,
        ...(dictionary.size
          ? {
              characterData: true,
              attributes: true,
              attributeFilter: ['title', 'aria-label', 'alt', 'placeholder'],
            }
          : {}),
      })
    if (!dead && catalog && (i18n.locale === 'en' || loaded.has(i18n.locale)))
      doc.dispatchEvent(
        new window.CustomEvent('game:catalog-ready', { detail: { lang: i18n.locale, text } }),
      )
  }
  function choose(code: string) {
    if (dead || !Object.hasOwn(languageNames, code)) return false
    manual = true
    const old = i18n.locale
    i18n.setLocale(code)
    if (i18n.locale === old) {
      refresh()
      modal?.refresh()
    }
    return true
  }
  function followBrowser() {
    if (dead) return
    manual = false
    const old = i18n.locale
    reset()
    if (i18n.locale === old) {
      refresh()
      modal?.refresh()
    }
  }
  function reset() {
    try {
      ;(storage ?? globalThis.localStorage).removeItem(id + ':sdk.locale')
    } catch {
      /* transient preference */
    }
    automaticLocale()
  }
  function automaticLocale() {
    if (!manual) detect()
  }
  const page = {
    get automatic() {
      return !manual
    },
    openPopup(opener?: HTMLElement | null) {
      if (ready && !dead) getPopup().open(opener)
    },
    closePopup() {
      modal?.close()
    },
    i18n,
    text,
    choose,
    followBrowser,
    destroy() {
      if (dead) return
      dead = true
      doc.removeEventListener('game:hydrated', onReady)
      window.removeEventListener('languagechange', automaticLocale)
      unsubscribe()
      modal?.destroy()
      triggers.clear()
      refresh()
      pickers.clear()
      for (const [key, value] of Object.entries(originals)) {
        if (value === null) root.removeAttribute(key)
        else root.setAttribute(key, value)
      }
      delete doc[pageKey]
    },
  }
  const unsubscribe = i18n.subscribe(refresh)
  doc[pageKey] = i18n
  if (!ready) doc.addEventListener('game:hydrated', onReady, { once: true })
  refresh()
  window.addEventListener('languagechange', automaticLocale)
  return page
}
