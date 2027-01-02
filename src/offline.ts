export type OfflineMode = 'online' | 'offline'

export interface OfflineOptions {
  enabled: boolean
  modes?: Record<string, OfflineMode>
  /** Public asset directories relative to the deployment root. Use "." for a static game. */
  assets?: string[]
  /** Map anonymous launch routes to static HTML files in the deployment. */
  pages?: Record<string, string>
  /** Omit optional files or subdirectories under an asset root. */
  exclude?: string[]
  /** Public asset revision parameters, e.g. ["v"]. Other query strings bypass the cache. */
  revisions?: string[]
  /** Security policies to preserve on the offline HTML response. */
  headers?: Record<string, string>
}

export type OfflineState = {
  status: 'checking' | 'downloading' | 'ready' | 'unavailable'
  online: boolean
  ready: boolean
  completed: number
  total: number
}

/** Observe the worker without changing registration, save data or the game's active mode. */
export function mountOffline(modes: Record<string, OfflineMode> = {}) {
  let sw: ServiceWorkerContainer | undefined
  try {
    sw = navigator.serviceWorker
  } catch {
    /* Storage may be disabled. */
  }
  const listeners = new Set<(state: OfflineState) => void>()
  let closed = false
  let state: OfflineState = {
    status: sw ? 'checking' : 'unavailable',
    online: navigator.onLine !== false,
    ready: false,
    completed: 0,
    total: 0,
  }
  const read = () => ({ ...state })
  function update(next: Partial<OfflineState>) {
    if (closed) return
    state = { ...state, ...next }
    for (const listener of listeners) listener(read())
  }
  function check() {
    if (document.hidden) return
    sw?.controller?.postMessage({ type: 'game:offline:check' })
  }
  function reportOnline(online: boolean) {
    if (online !== state.online) update({ online })
  }
  function connected() {
    update({ online: true })
    check()
  }
  function disconnected() {
    update({ online: false })
  }
  function receive(event: MessageEvent) {
    const data = event.data
    if (data?.type !== 'game:offline:state') return
    if (data.status === 'downloading') {
      update({ status: data.status, completed: data.completed, total: data.total })
    } else if (event.source === sw?.controller) {
      const ready = data.status === 'ready'
      update({
        status: ready ? 'ready' : 'unavailable',
        ready,
        completed: data.completed,
        total: data.total,
      })
    } else if (data.status === 'unavailable') {
      if (sw?.controller) check()
      else update({ status: 'unavailable', ready: false })
    }
  }
  window.addEventListener('online', connected)
  window.addEventListener('offline', disconnected)
  window.addEventListener('pageshow', check)
  document.addEventListener('visibilitychange', check)
  sw?.addEventListener('controllerchange', check)
  sw?.addEventListener('message', receive)
  check()
  return {
    getState: read,
    isReady: () => state.ready,
    isOnline: () => state.online,
    canPlay: (mode: string) => state.online || (state.ready && modes[mode] === 'offline'),
    check,
    reportOnline,
    onChange(listener: (state: OfflineState) => void) {
      listeners.add(listener)
      listener(read())
      return () => listeners.delete(listener)
    },
    destroy() {
      closed = true
      listeners.clear()
      window.removeEventListener('online', connected)
      window.removeEventListener('offline', disconnected)
      window.removeEventListener('pageshow', check)
      document.removeEventListener('visibilitychange', check)
      sw?.removeEventListener('controllerchange', check)
      sw?.removeEventListener('message', receive)
    },
  }
}
