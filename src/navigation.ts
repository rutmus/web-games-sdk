/** Return to the preceding screen. A step may also open a confirmation. */
export type BackStep = () => void
export type BackOptions = {
  window?: Window
  /** Native dialogs are automatic. Exclude dialogs managed by a separate router. */
  dialogs?: boolean | ((dialog: HTMLDialogElement) => boolean)
}
export type BackNavigation = {
  sync: () => void
  destroy: () => void
}
type Layer = { close: BackStep; dialog?: HTMLDialogElement; stop?: BackStep }
const managers = new WeakMap<Window, (layer: Layer) => BackStep>()
const key = '__rutmusBack'
function marker(state: unknown) {
  if (!state || typeof state !== 'object' || !(key in state)) return
  const m = state[key]
  if (!m || typeof m !== 'object' || !('id' in m) || !('depth' in m)) return
  const { id, depth } = m
  if (
    typeof id === 'string' &&
    typeof depth === 'number' &&
    Number.isSafeInteger(depth) &&
    depth >= 0
  )
    return { id, depth }
}

/** An in-page traversal can keep its current board even when a router listens on popstate. */
export function isGameBackState(state: unknown) {
  return !!marker(state)
}

/** Register an overlay above the game's screens. Unregister it on dismissal. */
export function registerBackLayer(close: BackStep, w = window as Window): BackStep {
  return managers.get(w)?.({ close }) ?? (() => {})
}

/** One controller per game document. Call sync after changing the screen stack. */
export function mountBackNavigation(
  options: BackOptions & { steps?: () => readonly BackStep[] } = {},
): BackNavigation {
  const w = (options.window ?? window) as Window & typeof globalThis
  if (managers.has(w)) throw Error('Back navigation is already mounted')
  const h = w.history,
    doc = w.document
  const start = marker(h.state)
  const id = start?.id ?? Math.random().toString(36).slice(2)
  let depth = start?.depth ?? 0
  let moving = false,
    disposed = false
  let timer: number | undefined
  const layers: Layer[] = []
  // A React commit can remove a dialog immediately before observer delivery.
  const active = () => layers.filter((l) => !l.dialog || (l.dialog.open && l.dialog.isConnected))
  const state = (n: number) => ({ ...h.state, [key]: { id, depth: n } })
  // Reuse the original visit. Never push a sentinel before Home.
  if (!start) h.replaceState(state(0), '')
  function sync() {
    if (disposed || moving) return
    const count = (options.steps?.().length ?? 0) + active().length
    if (count < depth) {
      // An in-game button, Android's native close request or Escape already
      // removed a layer. Wait for the traversal before adding more entries.
      moving = true
      h.go(count - depth)
      return
    }
    while (count > depth) {
      h.pushState(state(depth + 1), '')
      depth++
    }
  }
  function add(layer: Layer) {
    layers.push(layer)
    queueMicrotask(sync)
    return () => {
      const i = layers.indexOf(layer)
      if (i < 0) return
      layers.splice(i, 1)
      layer.stop?.()
      queueMicrotask(sync)
    }
  }
  managers.set(w, add)
  function track(panel: HTMLDialogElement) {
    if (!panel.open || !panel.isConnected || layers.some((l) => l.dialog === panel)) return
    if (
      options.dialogs === false ||
      (typeof options.dialogs === 'function' && !options.dialogs(panel))
    )
      return
    // Watch the attribute directly. The close event can arrive a frame later.
    const observer = new w.MutationObserver(() => {
      if (!panel.open || !panel.isConnected) remove()
    })
    const remove = add({
      dialog: panel,
      close: () => {
        if (typeof panel.requestClose === 'function') panel.requestClose()
        else if (panel.dispatchEvent(new w.Event('cancel', { cancelable: true }))) panel.close()
      },
      stop: () => {
        observer.disconnect()
        panel.removeEventListener('close', check)
      },
    })
    function check() {
      if (!panel.open || !panel.isConnected) remove()
    }
    panel.addEventListener('close', check)
    observer.observe(panel, { attributes: true, attributeFilter: ['open'] })
    // Some views remove an open dialog when unmounting it.
    if (panel.parentNode) observer.observe(panel.parentNode, { childList: true })
  }
  function focus(event: Event) {
    // composedPath includes feedback and installation panels inside shadow roots.
    for (const node of event.composedPath()) {
      if ((node as Element).localName === 'dialog') {
        track(node as HTMLDialogElement)
        break
      }
    }
  }
  function pop(event: PopStateEvent) {
    const next = marker(event.state)
    if (!next || next.id !== id) return
    const back = !moving && next.depth < depth
    moving = false
    depth = next.depth
    if (!back) {
      sync()
      return
    }
    const close = active().at(-1)?.close ?? options.steps?.().at(-1)
    // React may commit after the event. Reconcile even if the action vetoed
    // dismissal or replaced the screen with a leave confirmation.
    w.clearTimeout(timer)
    timer = w.setTimeout(sync, 0)
    close?.()
  }
  function toggle(event: Event) {
    const target = event.target as HTMLDialogElement | null
    if (target?.localName === 'dialog')
      queueMicrotask(() => {
        if (!disposed) track(target)
      })
  }
  doc.addEventListener('beforetoggle', toggle, true)
  w.addEventListener('popstate', pop)
  doc.addEventListener('focusin', focus, true)
  for (const panel of doc.querySelectorAll<HTMLDialogElement>('dialog[open]')) track(panel)
  sync()
  return {
    sync,
    destroy() {
      disposed = true
      w.clearTimeout(timer)
      doc.removeEventListener('focusin', focus, true)
      doc.removeEventListener('beforetoggle', toggle, true)
      w.removeEventListener('popstate', pop)
      for (const layer of layers) layer.stop?.()
      layers.length = 0
      if (managers.get(w) === add) managers.delete(w)
    },
  }
}
