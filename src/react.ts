'use client'
import {
  createContext,
  createElement,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
  type ChangeEvent,
} from 'react'
import { createGame, type GameConfig, type Game } from './index.js'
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
