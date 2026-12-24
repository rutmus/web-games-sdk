import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { GameProvider, InstallButton, FeedbackButton, useGame } from '@rutmus/web-games-sdk/react'
import type { GameConfig } from '@rutmus/web-games-sdk'

// Keep worker scope and assets local to this example, even on a shared site.
const icon = new URL('star-192.png', document.baseURI).pathname
const worker = new URL('game-sw.js', document.baseURI).pathname
const config: GameConfig = {
  id: 'starlight-react',
  name: 'Starlight',
  install: { icon, worker },
  feedback: { icon, submit: () => 200 },
}
function Counter() {
  const game = useGame()
  const [stars, setStars] = useState(() => game.storage.load<number>('stars', 0))
  return (
    <main>
      <header>
        <small>Web Games SDK · React</small>
        <h1>Starlight</h1>
      </header>
      <button
        id="collect"
        aria-label="Collect a star"
        onClick={() => {
          const next = stars + 1
          game.storage.save('stars', next)
          setStars(next)
        }}
      />
      <output aria-live="polite">
        {stars} {stars === 1 ? 'star' : 'stars'} collected
      </output>
      <section>
        <InstallButton />
        <FeedbackButton context="demo" />
      </section>
      <small>Stars save locally. This demo discards feedback.</small>
    </main>
  )
}
createRoot(document.getElementById('root')!).render(
  <GameProvider config={config}>
    <Counter />
  </GameProvider>,
)
