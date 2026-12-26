import type { createMetrics } from './services.js'

export type GameResult = 'win' | 'loss' | 'draw' | 'completed' | 'abandoned'
export type PlayState = 'idle' | 'playing' | 'paused'
/** Optional event vocabulary. Explicit transitions only, one start and end per play. */
export function createGameEvents(metrics: Pick<ReturnType<typeof createMetrics>, 'track'>) {
  let state: PlayState = 'idle'
  function transition(next: PlayState, event: string, result?: GameResult) {
    state = next
    return metrics.track(event, result ? { result } : {})
  }
  const skip = () => Promise.resolve(false)
  return {
    getState: (): PlayState => state,
    start: () => (state === 'idle' ? transition('playing', 'game_started') : skip()),
    pause: () => (state === 'playing' ? transition('paused', 'game_paused') : skip()),
    resume: () => (state === 'paused' ? transition('playing', 'game_resumed') : skip()),
    end: (result: GameResult = 'completed') =>
      state !== 'idle' && ['win', 'loss', 'draw', 'completed', 'abandoned'].includes(result)
        ? transition('idle', 'game_ended', result)
        : skip(),
    reset() {
      state = 'idle'
    },
  }
}
export * from './providers.js'
