/** Keep the play area inside the visible viewport without counteracting pinch zoom. */
export function mountViewport(root: HTMLElement = document.documentElement) {
  const viewport = window.visualViewport
  const prevHeight = root.style.getPropertyValue?.('--game-height') ?? ''
  const prevTop = root.style.getPropertyValue?.('--game-top') ?? ''
  let frame = 0
  function measure() {
    frame = 0
    if (viewport && Math.abs(viewport.scale - 1) > 0.01) return
    const height = viewport?.height || window.innerHeight || root.clientHeight
    if (!(height > 0)) return
    root.style.setProperty('--game-height', Math.floor(height) + 'px')
    root.style.setProperty('--game-top', Math.floor(Math.max(0, viewport?.offsetTop || 0)) + 'px')
  }
  function update() {
    if (!frame) frame = window.requestAnimationFrame(measure)
  }
  const bindings: [EventTarget, string[]][] = [
    [window, ['resize', 'orientationchange', 'pageshow', 'focus']],
    [document, ['visibilitychange', 'fullscreenchange']],
  ]
  if (viewport) bindings.push([viewport, ['resize', 'scroll']])
  measure()
  for (const [target, events] of bindings)
    for (const event of events) target.addEventListener(event, update)
  return () => {
    if (frame) window.cancelAnimationFrame(frame)
    for (const [target, events] of bindings)
      for (const event of events) target.removeEventListener(event, update)
    root.style.setProperty('--game-height', prevHeight)
    root.style.setProperty('--game-top', prevTop)
  }
}
