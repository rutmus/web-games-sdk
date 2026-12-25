export type Properties = Record<string, string | boolean | number | null>
export interface Metric {
  event: string
  id: string
  properties: Properties
}
export type MetricSink = (metric: Metric) => void | Promise<void>

export function createMetrics(sink?: MetricSink, gate?: () => boolean) {
  let allowed = false
  let id = ''
  function enabled() {
    const nav = globalThis.navigator as (Navigator & { globalPrivacyControl?: boolean }) | undefined
    return !!(
      allowed &&
      sink &&
      nav &&
      !nav.globalPrivacyControl &&
      !['1', 'yes'].includes(nav.doNotTrack ?? '') &&
      (!gate || gate())
    )
  }
  return {
    enabled,
    consent(value: boolean) {
      allowed = value === true
      if (!allowed) id = ''
    },
    async track(event: string, properties: Properties = {}) {
      if (!enabled() || !sink) return false
      try {
        id ||= crypto.randomUUID()
        await sink({ event, id, properties })
        return true
      } catch {
        return false
      }
    },
  }
}

export type StorageBackend = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
export function createStorage(namespace: string, backend?: StorageBackend) {
  if (typeof namespace !== 'string' || !/^[\w-]+$/.test(namespace))
    throw new TypeError('Invalid save namespace')
  const store = () => backend ?? globalThis.localStorage
  const key = (slot: string) => namespace + ':' + slot
  return {
    save(slot: string, data: unknown, version = 1) {
      if (!Number.isSafeInteger(version) || version < 1) return false
      try {
        const encoded = JSON.stringify({ version, data })
        if (!Object.hasOwn(JSON.parse(encoded), 'data')) return false
        store().setItem(key(slot), encoded)
        return true
      } catch {
        return false
      }
    },
    /** Migrations run in memory only. Persist the result explicitly after verification. */
    load<T>(
      slot: string,
      fallback: T,
      version = 1,
      migrate?: (oldData: unknown, from: number) => T,
    ): T {
      try {
        const raw = store().getItem(key(slot))
        if (!raw) return fallback
        const entry = JSON.parse(raw)
        if (
          !Number.isSafeInteger(entry?.version) ||
          entry.version < 1 ||
          !Object.hasOwn(entry, 'data')
        )
          return fallback
        if (entry.version === version) return entry.data as T
        if (entry.version < version && migrate) return migrate(entry.data, entry.version)
      } catch {
        /* Unavailable storage or a corrupt save. */
      }
      return fallback
    },
    remove(slot: string) {
      try {
        store().removeItem(key(slot))
        return true
      } catch {
        return false
      }
    },
  }
}

export function createAudio() {
  let ctx: AudioContext | undefined,
    master: GainNode | undefined,
    volume = 1
  function setVolume(value: number) {
    volume = Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0
    if (master) master.gain.value = volume
  }
  return {
    setVolume,
    async unlock() {
      try {
        if (!ctx) {
          ctx = new AudioContext()
          master = ctx.createGain()
          master.connect(ctx.destination)
          setVolume(volume)
        }
        if (ctx.state === 'suspended') await ctx.resume()
        return ctx?.state === 'running'
      } catch {
        return false
      }
    },
    play(buffer: AudioBuffer) {
      if (!ctx || !master || !volume || ctx.state !== 'running') return
      const sound = ctx.createBufferSource()
      sound.buffer = buffer
      sound.connect(master)
      sound.start()
      return sound
    },
    async destroy() {
      const old = ctx
      ctx = undefined
      master = undefined
      if (old && old.state !== 'closed') await old.close()
    },
  }
}

/** Opaque device-local nickname. Never use this as proof of identity. */
export function guestId(store: ReturnType<typeof createStorage>) {
  const saved = store.load<string>('guest', '')
  if (typeof saved === 'string' && /^[a-f0-9-]{36}$/i.test(saved)) return saved
  const id = crypto.randomUUID()
  store.save('guest', id)
  return id
}
export function gameLink(base: string, params: Record<string, string> = {}) {
  const u = new URL(base)
  if (!['http:', 'https:'].includes(u.protocol) || u.username || u.password)
    throw new TypeError('Expected an HTTP(S) address')
  for (const [key, value] of Object.entries(params)) u.searchParams.set(key, value)
  return u.href
}
export function supportLink(base: string, game: string) {
  return gameLink(base, { from: game })
}
export function watchErrors(report: (kind: 'exception' | 'rejection') => void) {
  const exception = () => report('exception')
  const rejection = () => report('rejection')
  window.addEventListener('error', exception)
  window.addEventListener('unhandledrejection', rejection)
  return () => {
    window.removeEventListener('error', exception)
    window.removeEventListener('unhandledrejection', rejection)
  }
}
