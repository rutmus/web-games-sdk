import type { createStorage } from './services.js'

export const en = /* @__PURE__ */ Object.freeze({
  play: 'Play',
  start: 'Start',
  pause: 'Pause',
  resume: 'Resume',
  restart: 'Restart',
  playAgain: 'Play again',
  quit: 'Quit',
  home: 'Home',
  menu: 'Menu',
  back: 'Back',
  next: 'Next',
  continue: 'Continue',
  help: 'Help',
  settings: 'Settings',
  language: 'Language',
  sound: 'Sound',
  music: 'Music',
  on: 'On',
  off: 'Off',
  save: 'Save',
  cancel: 'Cancel',
  close: 'Close',
  done: 'Done',
  yes: 'Yes',
  no: 'No',
  loading: 'Loading…',
  score: 'Score',
  bestScore: 'Best score',
  level: 'Level',
  time: 'Time',
  lives: 'Lives',
  gameOver: 'Game over',
  youWin: 'You win!',
  youLose: 'You lose',
  draw: 'Draw',
  player: 'Player',
  players: 'Players',
  yourTurn: 'Your turn',
  waiting: 'Waiting for players…',
  joinRoom: 'Join room',
  createRoom: 'Create room',
  share: 'Share',
  copyLink: 'Copy link',
  leaderboard: 'Leaderboard',
  install: 'Install',
  installGame: 'Install game',
  feedback: 'Feedback',
  bugReport: 'Bug report',
  installTitle: 'Install {name}',
  installReady: 'Launch the game from its own icon in a separate window.',
  installIos:
    'In Safari, tap Share and choose Add to Home Screen. Turn on Open as Web App if shown, then tap Add.',
  installAndroid:
    'In Chrome, tap ⋮, then Add to Home screen or Install app. Choose Install if asked.',
  installMac: 'In Safari, choose File → Add to Dock, then click Add.',
  installDesktop:
    'In Chrome or Edge, use the install icon in the address bar or Install in the browser menu. If already installed, open the game from your apps.',
  gotIt: 'Got it',
  continueToGame: 'Continue to game',
  sendFeedback: 'Send feedback',
  closeFeedback: 'Close feedback',
  feedbackQuestion: 'What would you like to share?',
  yourMessage: 'Your message',
  gameTimers: 'Game timers keep running.',
  thanks: 'Thanks for helping us improve the game.',
  bugHint: 'What were you trying to do? What happened instead?',
  feedbackHint: 'What did you enjoy? What would you change?',
  bugPrivacy:
    'Includes your game mode, screen orientation and whether you’re using the app. Please leave out personal details.',
  feedbackPrivacy:
    'Includes the game and where you opened this form. Please leave out personal details.',
  sending: 'Sending…',
  sendReport: 'Send report',
  emptyMessage: 'Write a message first.',
  tryLater: 'Please wait a moment before trying again.',
  sendFailed: 'Couldn’t send. Your message is here. Please try again.',
  offlineError: 'Couldn’t send. Check your connection and try again.',
  messageSent: 'Message sent',
})

export type SharedDictionary = Readonly<Record<keyof typeof en, string>>
export type PluralMessage = Readonly<
  Partial<Record<Intl.LDMLPluralRule, string>> & { other: string }
>
export type Dictionary = Readonly<Record<string, string | PluralMessage>>
export interface I18nOptions {
  /** A language tag, or 'auto' to try the browser preferences at init. */
  locale?: string
  /** Final language before English. Defaults to English. */
  fallback?: string
  /** Include shared packs here, optionally extended with game-specific text. */
  messages?: Readonly<Record<string, Dictionary>>
  /** Save explicit choices in this game's storage. Off by default. */
  persist?: boolean
}

type Values = Readonly<Record<string, string | number>>

function canonical(value: unknown) {
  if (typeof value !== 'string') return
  try {
    return Intl.getCanonicalLocales(value)[0]
  } catch {
    return
  }
}

function parents(tag: string) {
  if (!tag.includes('-')) return [tag]
  const parts = new Intl.Locale(tag).baseName.split('-')
  const result = [tag]
  while (parts.length) {
    result.push(parts.join('-'))
    parts.pop()
  }
  return [...new Set(result)]
}

function direction(locale: string) {
  const script = new Intl.Locale(locale).maximize().script
  return /^(Arab|Hebr|Thaa|Nkoo|Adlm|Syrc|Rohg|Mand|Samr|Yezi)$/.test(script ?? '') ? 'rtl' : 'ltr'
}

// Keep all mutable state local. Even a custom save backend is untouched until init.
export function createI18n(options: I18nOptions = {}, storage?: ReturnType<typeof createStorage>) {
  const packs = new Map<string, Dictionary>([['en', en]])
  for (const [tag, messages] of Object.entries(options.messages ?? {})) {
    const id = canonical(tag)
    if (!id) throw new TypeError('Invalid language tag: ' + tag)
    packs.set(id, { ...packs.get(id), ...messages })
  }
  function match(value: unknown) {
    const tag = canonical(value)
    return tag && parents(tag).find((candidate) => packs.has(candidate))
  }
  const fallback = match(options.fallback) ?? 'en'
  let locale = match(options.locale) ?? fallback
  const listeners = new Set<() => void>()
  let chosen = false
  let chain = lookup(locale)
  let numbers: Intl.NumberFormat | undefined
  let dir: 'ltr' | 'rtl' | undefined
  function lookup(tag: string) {
    return [...new Set([...parents(tag), ...parents(fallback), 'en'])]
      .filter((lang) => packs.has(lang))
      .map((lang) => {
        const messages = packs.get(lang)!
        let rules: Intl.PluralRules | undefined
        // Plain strings need neither a number formatter nor plural rules.
        return (key: string, count: string | number | undefined) => {
          if (!Object.hasOwn(messages, key)) return
          const entry = messages[key]
          if (typeof entry === 'string') return entry
          const form =
            typeof count === 'number'
              ? (rules ??= new Intl.PluralRules(lang)).select(count)
              : 'other'
          return entry?.[form] ?? entry?.other
        }
      })
  }

  function change(next: string) {
    if (next === locale) return
    locale = next
    chain = lookup(next)
    numbers = undefined
    dir = undefined
    for (const notify of [...listeners]) notify()
  }
  function restore() {
    if (chosen) return
    const saved = options.persist && storage ? match(storage.load('sdk.locale', null)) : undefined
    if (saved) return change(saved)
    if (options.locale === 'auto') detect()
  }
  function detect() {
    if (typeof navigator !== 'undefined') {
      for (const preference of navigator.languages?.length
        ? navigator.languages
        : [navigator.language]) {
        const next = match(preference)
        if (next) return change(next)
      }
    }
    change(fallback)
  }
  function setLocale(tag: string) {
    const next = match(tag)
    if (!next) return false
    chosen = true
    if (options.persist) storage?.save('sdk.locale', next)
    change(next)
    return true
  }
  function t(key: string, values: Values = {}): string {
    for (const resolve of chain) {
      const template = resolve(key, values.count)
      if (typeof template !== 'string') continue
      return template.replace(/\{([A-Za-z_]\w*)\}/g, (token, name: string) => {
        if (!Object.hasOwn(values, name)) return token
        const value = values[name]
        return typeof value === 'number'
          ? (numbers ??= new Intl.NumberFormat(locale)).format(value)
          : (value ?? token)
      })
    }
    return key
  }
  const i18n = {
    get locale() {
      return locale
    },
    get dir() {
      return (dir ??= direction(locale))
    },
    locales: Object.freeze([...packs.keys()]),
    t,
    setLocale,
    subscribe(notify: () => void) {
      listeners.add(notify)
      return () => {
        listeners.delete(notify)
      }
    },
  }
  return { i18n, restore, detect }
}
export type I18n = ReturnType<typeof createI18n>['i18n']

// Read only an explicitly mounted controller. Instances created by createGame remain isolated.
export function pageLanguage(): I18n {
  const key = Symbol.for('web-games-sdk.page-language')
  return (
    (globalThis.document as (Document & { [key]?: I18n }) | undefined)?.[key] ?? createI18n().i18n
  )
}
