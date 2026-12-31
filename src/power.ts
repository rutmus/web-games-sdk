import { mountLifecycle } from './lifecycle.js'

const key = 'web-games:battery-saver:v1'
let preference: boolean | undefined
const subscribers = new Set<() => void>()

/** Cached so a renderer never reads storage on every frame. */
export function batterySaver() {
  if (preference === undefined) {
    if (typeof window === 'undefined') return false
    try {
      preference = window.localStorage.getItem(key) === '1'
    } catch {
      preference = false
    }
  }
  return preference
}
export function setBatterySaver(enabled: boolean) {
  if (typeof window === 'undefined') return
  preference = enabled
  try {
    window.localStorage.setItem(key, enabled ? '1' : '0')
  } catch {
    /* Session-only storage */
  }
  for (const change of subscribers) change()
}
export function onBatterySaverChange(change: () => void) {
  subscribers.add(change)
  return () => {
    subscribers.delete(change)
  }
}

const names: Record<string, string> = {
  en: 'Battery saver',
  he: 'חיסכון בסוללה',
  ar: 'توفير البطارية',
  es: 'Ahorro de batería',
  fr: 'Économie de batterie',
  de: 'Energiesparmodus',
  it: 'Risparmio energetico',
  pt: 'Poupar bateria',
  ru: 'Энергосбережение',
  ja: '省電力モード',
  ko: '절전 모드',
  zh: '省电模式',
  hi: 'बैटरी सेवर',
  nl: 'Batterijbesparing',
  sv: 'Batterisparläge',
  fi: 'Virransäästö',
  da: 'Batterisparer',
  no: 'Batterisparing',
  nb: 'Batterisparing',
  pl: 'Oszczędzanie baterii',
  tr: 'Pil tasarrufu',
  el: 'Εξοικονόμηση μπαταρίας',
  id: 'Hemat baterai',
  th: 'ประหยัดแบตเตอรี่',
  vi: 'Tiết kiệm pin',
  cs: 'Úspora baterie',
  uk: 'Економія заряду',
  ro: 'Economisire baterie',
  hu: 'Energiatakarékos mód',
  ms: 'Penjimat bateri',
}
export function batterySaverLabel(locale = 'en') {
  return names[locale.toLowerCase().split(/[-_]/)[0]!] ?? names.en!
}

/** Bind an existing checkbox. The caller owns layout and removal. */
export function bindBatterySaver(input: HTMLInputElement) {
  const sync = () => {
    input.checked = batterySaver()
  }
  const change = () => setBatterySaver(input.checked)
  sync()
  input.addEventListener('change', change)
  const off = onBatterySaverChange(sync)
  return () => {
    off()
    input.removeEventListener('change', change)
  }
}

/** Gate painting, never simulation. Pass RAF timestamps in milliseconds. */
export function createFrameGate(normalFps = 20, saverFps = 10) {
  if (![normalFps, saverFps].every((n) => Number.isFinite(n) && n > 0))
    throw new RangeError('Expected positive frame rates')
  let last = -Infinity
  return {
    reset() {
      last = -Infinity
    },
    due(now: number, force = false) {
      if (!Number.isFinite(now)) return false
      const interval = 1000 / (batterySaver() ? saverFps : normalFps)
      if (!force && now >= last && now - last < interval - 0.5) return false
      last = now
      return true
    },
  }
}

/** Delay measured after completion. Refresh once on return, including a wake during a request. */
export function visiblePoll(
  task: () => void | Promise<void>,
  delay: number | (() => number),
  onError?: (error: unknown) => void,
) {
  let stopped = false,
    busy = false,
    again = false,
    timer: ReturnType<typeof setTimeout> | undefined
  const life = mountLifecycle({
    onChange: () => {
      clearTimeout(timer)
      void poll()
    },
  })
  const active = () => !stopped && !life.getState().paused && life.getState().online
  async function poll() {
    if (!active()) return
    if (busy) {
      again = true
      return
    }
    busy = true
    again = false
    try {
      await task()
    } catch (error) {
      onError?.(error)
    } finally {
      busy = false
      if (active()) {
        const ms = typeof delay === 'function' ? delay() : delay
        timer = setTimeout(poll, again ? 0 : Number.isFinite(ms) ? Math.max(1, ms) : 1000)
      }
    }
  }
  void poll()
  return () => {
    stopped = true
    clearTimeout(timer)
    life.destroy()
  }
}

/** Only resume contexts this observer suspended. Never acquire a context here. */
export function pauseAudioWhenHidden(context: AudioContext) {
  if (
    typeof window === 'undefined' ||
    typeof document === 'undefined' ||
    !window.addEventListener ||
    !document.addEventListener
  )
    return () => {}
  let owned = false
  const restore = () => {
    if (!owned) return
    owned = false
    if (context.state !== 'closed') void context.resume().catch(() => {})
  }
  const life = mountLifecycle({
    onPause() {
      if (context.state !== 'running' || typeof context.suspend !== 'function') return
      owned = true
      void context.suspend().catch(() => {})
    },
    onResume: restore,
  })
  return () => {
    life.destroy()
    restore()
  }
}
