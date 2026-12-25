export interface LifecycleState {
  /** The page is hidden, frozen, or being navigated away from. */
  paused: boolean
  online: boolean
}
export interface LifecycleOptions {
  onPause?: (state: LifecycleState) => void
  /** The page can run again. The game decides whether play should resume. */
  onResume?: (state: LifecycleState) => void
  onChange?: (state: LifecycleState) => void
}

/** Observe browser state without changing a game's clock, audio, or network connection. */
export function mountLifecycle(options: LifecycleOptions = {}) {
  let hidden = false,
    frozen = false,
    online = navigator.onLine !== false
  const read = () => ({ paused: hidden || frozen || document.visibilityState === 'hidden', online })
  let state = read()
  const listeners: (() => void)[] = []
  function watch(target: EventTarget, name: string, change?: () => void) {
    const update = () => {
      change?.()
      const next = read()
      const previous = state
      if (next.paused === previous.paused && next.online === previous.online) return
      state = next
      if (next.paused !== previous.paused)
        (next.paused ? options.onPause : options.onResume)?.({ ...state })
      options.onChange?.({ ...state })
    }
    target.addEventListener(name, update)
    listeners.push(() => target.removeEventListener(name, update))
  }
  if (state.paused) options.onPause?.({ ...state })
  watch(document, 'visibilitychange')
  watch(document, 'freeze', () => {
    frozen = true
  })
  watch(document, 'resume', () => {
    frozen = false
  })
  watch(window, 'pagehide', () => {
    hidden = true
  })
  watch(window, 'pageshow', () => {
    hidden = frozen = false
    online = navigator.onLine !== false
  })
  watch(window, 'offline', () => {
    online = false
  })
  watch(window, 'online', () => {
    online = true
  })
  return {
    getState: () => ({ ...state }),
    destroy() {
      for (const remove of listeners.splice(0)) remove()
    },
  }
}
