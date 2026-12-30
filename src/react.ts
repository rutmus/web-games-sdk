'use client'
import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useRef,
  useEffect,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
  type ChangeEvent,
} from 'react'
import { createGame, type GameConfig, type Game } from './index.js'
import { mountLanguagePopup, type LanguagePopupOptions } from './picker.js'
const Context = createContext<Game | null>(null)
export function GameProvider({ config, children }: { config: GameConfig; children?: ReactNode }) {
  const game = useMemo(() => createGame(config), [config])
  useEffect(() => {
    game.init()
    return game.destroy
  }, [game])
  return createElement(Context.Provider, { value: game }, children)
}
export function useGame() {
  const game = useContext(Context)
  if (!game) throw new Error('useGame requires a GameProvider')
  return game
}
export function useI18n() {
  const { i18n } = useGame()
  const getLocale = () => i18n.locale
  useSyncExternalStore(i18n.subscribe, getLocale, getLocale)
  return i18n
}
export function LanguageSelect({ className }: { className?: string }) {
  const { locale, locales, dir, t, setLocale } = useI18n()
  const options = useMemo(
    () =>
      locales.map((tag) =>
        createElement(
          'option',
          { key: tag, value: tag, lang: tag, dir: 'auto' },
          new Intl.DisplayNames([tag], { type: 'language' }).of(new Intl.Locale(tag).baseName) ??
            tag,
        ),
      ),
    [locales],
  )
  return createElement(
    'select',
    {
      className,
      value: locale,
      lang: locale,
      dir,
      'aria-label': t('language'),
      onChange: (event: ChangeEvent<HTMLSelectElement>) => setLocale(event.currentTarget.value),
    },
    options,
  )
}
/** Open the shared dialog from any game-rendered button. No DOM work during render. */
export function useLanguagePopup({ parent, className, flag }: LanguagePopupOptions = {}) {
  const { i18n } = useGame()
  const popup = useRef<ReturnType<typeof mountLanguagePopup> | null>(null)
  useEffect(() => {
    return () => {
      popup.current?.destroy()
      popup.current = null
    }
  }, [i18n])
  return useCallback(
    (opener?: HTMLElement | null) => {
      // A changing score or inline flag function must not dismiss a live dialog.
      if (popup.current?.dialog.open) return
      popup.current?.destroy()
      popup.current = mountLanguagePopup(i18n, { parent, className, flag })
      popup.current.open(opener)
    },
    [i18n, parent, className, flag],
  )
}

export function InstallButton({ children }: { children?: ReactNode }) {
  const game = useGame()
  const { t } = useI18n()
  return createElement(
    'button',
    { type: 'button', onClick: () => game.install.prompt() },
    children === undefined ? t('installGame') : children,
  )
}
export function FeedbackButton({
  children,
  context = 'menu',
}: {
  children?: ReactNode
  context?: string
}) {
  const game = useGame()
  const { t } = useI18n()
  return createElement(
    'button',
    { type: 'button', onClick: () => game.feedback.open(context) },
    children === undefined ? t('feedback') : children,
  )
}

/** Subscribe to the same headless tracker used by the optional DOM gallery. */
export function useAchievements(store: import('./achievements.js').Achievements) {
  const revision = useSyncExternalStore(store.subscribe, store.getRevision, store.getRevision)
  return useMemo(() => store.getAll(), [store, revision])
}

import { useLayoutEffect } from 'react'
import {
  mountBackNavigation,
  type BackNavigation,
  type BackOptions,
  type BackStep,
} from './navigation.js'

/** Declare the current stack from Home upwards. The last step handles Back. */
export function useGameBack(steps: readonly BackStep[], options: BackOptions = {}) {
  const latest = useRef(steps)
  const settings = useRef(options)
  const controller = useRef<BackNavigation | null>(null)
  useLayoutEffect(() => {
    latest.current = steps
    settings.current = options
    controller.current?.sync()
  })
  useLayoutEffect(() => {
    const nav = mountBackNavigation({
      window: options.window,
      steps: () => latest.current,
      dialogs: (panel) => {
        const value = settings.current.dialogs
        return typeof value === 'function' ? value(panel) : value !== false
      },
    })
    controller.current = nav
    return () => {
      controller.current = null
      nav.destroy()
    }
  }, [options.window])
}
