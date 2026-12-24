'use client'
import { createContext, createElement, useContext, useEffect, useMemo, type ReactNode } from 'react'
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
export function InstallButton({ children = 'Install game' }: { children?: ReactNode }) {
  const game = useGame()
  return createElement('button', { type: 'button', onClick: () => game.install.prompt() }, children)
}
export function FeedbackButton({
  children = 'Feedback',
  context = 'menu',
}: {
  children?: ReactNode
  context?: string
}) {
  const game = useGame()
  return createElement(
    'button',
    { type: 'button', onClick: () => game.feedback.open(context) },
    children,
  )
}
