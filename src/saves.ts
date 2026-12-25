import type { StorageBackend } from './services.js'

export type SaveBackend = StorageBackend | (() => StorageBackend)

// Minimal I/O primitives for games with their own conflict and recovery policy.
export function readSaveJSON(
  storage: Pick<StorageBackend, 'getItem'> | null,
  key: string,
): unknown {
  try {
    const text = storage?.getItem(key)
    return text == null ? null : JSON.parse(text)
  } catch {
    return null
  }
}

/** Strict write. Callers validate existing data and handle quota or serialization errors. */
export function writeSaveJSON(
  storage: Pick<StorageBackend, 'setItem'>,
  key: string,
  value: unknown,
): void {
  const text = JSON.stringify(value)
  if (text === undefined) throw new TypeError('Invalid save')
  storage.setItem(key, text)
}

/**
 * Existing saves keep their original names and wire format. The Storage methods
 * throw on error so a game's transaction or recovery logic can handle failures.
 * The convenience methods tolerate private browsing and quota failures.
 */
export function createSaveAdapter(prefix = '', backend?: SaveBackend) {
  const store = () =>
    typeof backend === 'function' ? backend() : (backend ?? globalThis.localStorage)
  const getItem = (key: string) => store().getItem(prefix + key)
  const setItem = (key: string, text: string) => store().setItem(prefix + key, text)
  const removeItem = (key: string) => store().removeItem(prefix + key)
  function readText(key: string, fallback = '') {
    try {
      return getItem(key) ?? fallback
    } catch {
      return fallback
    }
  }
  function writeText(key: string, value: string | number | boolean) {
    try {
      setItem(key, String(value))
      return true
    } catch {
      return false
    }
  }
  function readJSON<T>(key: string, fallback: T, valid?: (value: unknown) => boolean): T {
    try {
      const raw = getItem(key)
      if (raw === null) return fallback
      const value = JSON.parse(raw)
      return value == null || (valid && !valid(value)) ? fallback : value
    } catch {
      return fallback
    }
  }
  function writeJSON(key: string, value: unknown) {
    try {
      const raw = JSON.stringify(value)
      if (raw === undefined) return false
      const prior = getItem(key)
      if (prior !== null) JSON.parse(prior)
      setItem(key, raw)
      return true
    } catch {
      return false
    }
  }
  return { getItem, setItem, removeItem, readText, writeText, readJSON, writeJSON }
}

export type SaveAdapter = ReturnType<typeof createSaveAdapter>

export interface SaveSlotOptions<T> {
  key: string
  version: number
  storage?: StorageBackend
  valid: (value: unknown) => value is T
  migrate?: (data: unknown, from: number) => T
  /** Plain JSON at this separate key is version zero. The original stays intact. */
  legacyKey?: string
}

export type SaveSnapshot<T> =
  | { status: 'missing'; commit: (data: T) => boolean }
  | { status: 'ready' | 'migrated'; data: T; commit: (data: T) => boolean }
  | { status: 'invalid' | 'future' | 'unavailable' }

/** Each read returns a one-shot, optimistic commit. Reading never writes. */
export function createSaveSlot<T>(options: SaveSlotOptions<T>) {
  const { storage = createSaveAdapter(), version, key, valid, migrate, legacyKey } = options
  if (
    !key ||
    !Number.isSafeInteger(version) ||
    version < 1 ||
    legacyKey === key ||
    legacyKey === ''
  )
    throw new TypeError('Invalid save slot')
  function read(): SaveSnapshot<T> {
    let current: string | null,
      old: string | null = null
    try {
      current = storage.getItem(key)
      if (current === null && legacyKey !== undefined) old = storage.getItem(legacyKey)
    } catch {
      return { status: 'unavailable' }
    }
    let used = false
    const commit = (data: T) => {
      try {
        if (used || !valid(data)) return false
        const serialized = JSON.stringify({ version, data })
        const roundTrip = JSON.parse(serialized)
        if (!Object.hasOwn(roundTrip, 'data') || !valid(roundTrip.data)) return false
        if (storage.getItem(key) !== current) return false
        if (current === null && legacyKey !== undefined && storage.getItem(legacyKey) !== old)
          return false
        storage.setItem(key, serialized)
        used = true
        return true
      } catch {
        return false
      }
    }
    if (current === null && old === null) return { status: 'missing', commit }
    try {
      const entry = current === null ? { version: 0, data: JSON.parse(old!) } : JSON.parse(current)
      if (!Number.isSafeInteger(entry?.version) || entry.version < (current === null ? 0 : 1))
        return { status: 'invalid' }
      if (entry.version > version) return { status: 'future' }
      if (!Object.hasOwn(entry, 'data')) return { status: 'invalid' }
      const changed = entry.version < version
      if (changed && !migrate) return { status: 'invalid' }
      const data: unknown = changed ? migrate!(entry.data, entry.version) : entry.data
      if (!valid(data)) return { status: 'invalid' }
      return { status: changed ? 'migrated' : 'ready', data, commit }
    } catch {
      return { status: 'invalid' }
    }
  }
  return { read }
}
