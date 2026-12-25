import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  GameProvider,
  InstallButton,
  FeedbackButton,
  useLanguagePopup,
  useI18n,
  useGame,
} from '@rutmus/web-games-sdk/react'
import type { GameConfig } from '@rutmus/web-games-sdk'

import { languageFlagSrc, languageName } from '@rutmus/web-games-sdk/flags'
import { messages } from './messages.js'

// Keep worker scope and assets local to this example, even on a shared site.
const icon = new URL('star-192.png', document.baseURI).pathname
const worker = new URL('game-sw.js', document.baseURI).pathname
const config: GameConfig = {
  id: 'starlight-react',
  name: 'Starlight',
  i18n: { locale: 'auto', messages, persist: true },
  install: { icon, worker },
  feedback: { icon, submit: () => 200 },
}
function Counter() {
  const game = useGame()
  const { locale, dir, t } = useI18n()
  const openLanguages = useLanguagePopup({ className: 'star-languages' })
  const [stars, setStars] = useState(() => game.storage.load<number>('stars', 0))
  return (
    <main lang={locale} dir={dir}>
      <button
        type="button"
        className="language"
        aria-haspopup="dialog"
        onClick={(event) => openLanguages(event.currentTarget)}
      >
        <img alt="" src={languageFlagSrc(locale)} width="24" height="16" />
        <span>{t('language')}</span>
        <bdi>{languageName(locale)}</bdi>
        <svg aria-hidden="true" viewBox="0 0 16 16" width="16" height="16">
          <path d="m3 6 5 5 5-5" fill="none" stroke="currentColor" strokeWidth="2" />
        </svg>
      </button>
      <header lang="en" dir="ltr">
        <small>Web Games SDK · React</small>
        <h1>Starlight</h1>
      </header>
      <button
        id="collect"
        aria-label={t('collect')}
        onClick={() => {
          const next = stars + 1
          game.storage.save('stars', next)
          setStars(next)
        }}
      />
      <output aria-live="polite">{t('stars', { count: stars })}</output>
      <section>
        <InstallButton />
        <FeedbackButton context="demo" />
      </section>
      <small>{t('note')}</small>
    </main>
  )
}
createRoot(document.getElementById('root')!).render(
  <GameProvider config={config}>
    <Counter />
  </GameProvider>,
)
