import { pauseAudioWhenHidden } from './power.js'
/** Low-level acquisition for games that own their mixer and error handling. */
export function acquireAudioContext(
  current?: AudioContext | null,
  host: {
    AudioContext?: typeof AudioContext
    webkitAudioContext?: typeof AudioContext
  } = typeof window === 'undefined' ? globalThis : window,
): AudioContext {
  if (current && current.state !== 'closed') return current
  const Audio = host.AudioContext ?? host.webkitAudioContext
  if (!Audio) throw new Error('Web Audio unavailable')
  return new Audio()
}

export interface AudioBusOptions {
  context?: () => AudioContext
  volume?: number
  muted?: boolean
  pauseWhenHidden?: boolean
}

/** Synchronous acquisition keeps the first sound in the user gesture. */
export function createAudioBus(options: AudioBusOptions = {}) {
  let context: AudioContext | undefined
  let release: (() => void) | undefined
  let master: GainNode | undefined
  let muted = options.muted ?? false
  let volume = clamp(options.volume ?? 1)
  function clamp(value: number) {
    return Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0
  }
  function update() {
    if (master) master.gain.value = muted ? 0 : volume
  }
  function acquire() {
    if (context && context.state !== 'closed') return context
    release?.()
    release = undefined
    context = undefined
    master = undefined
    try {
      context = options.context ? options.context() : acquireAudioContext()
      if (options.pauseWhenHidden) release = pauseAudioWhenHidden(context)
      return context
    } catch {
      return undefined
    }
  }
  function output() {
    const ctx = acquire()
    if (!ctx) return
    if (!master) {
      const node = ctx.createGain()
      node.connect(ctx.destination)
      master = node
      update()
    }
    return master
  }
  async function unlock() {
    try {
      if (options.pauseWhenHidden && typeof document !== 'undefined' && document.hidden)
        return false
      const ctx = acquire()
      if (!ctx || !output()) return false
      if (ctx.state === 'suspended' || String(ctx.state) === 'interrupted') await ctx.resume()
      return ctx === context && ctx.state === 'running'
    } catch {
      return false
    }
  }
  return {
    acquire,
    output,
    unlock,
    setVolume(value: number) {
      volume = clamp(value)
      update()
    },
    setMuted(value: boolean) {
      muted = value
      update()
    },
    getState: () => ({ volume, muted, state: context?.state }),
    play(buffer: AudioBuffer) {
      if (!context || !master || !volume || muted || context.state !== 'running') return
      const sound = context.createBufferSource()
      sound.buffer = buffer
      sound.connect(master)
      sound.start()
      return sound
    },
    async destroy() {
      const old = context
      release?.()
      release = undefined
      context = undefined
      master = undefined
      if (old && old.state !== 'closed') await old.close()
    },
  }
}
