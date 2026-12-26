/** Local, finished rounds. Never use a room credential as an id. */
export type MatchSource = 'cpu' | 'public' | 'private' | 'local'
export type MatchOutcome = 'win' | 'loss' | 'draw'
export interface MatchSummary {
  id: string
  source: MatchSource
  outcome: MatchOutcome
  played: number
  duration: number | null
  moves: number
  variant?: string
  difficulty?: string
  reason?: 'timeout' | 'resign'
  seat?: number
}
export type CompletedMatch<T> = MatchSummary & { replay?: T }
export type MatchFilter = Pick<MatchSummary, 'source' | 'difficulty' | 'variant'>
export function filterMatches(rows: readonly MatchSummary[], filter: MatchFilter) {
  return rows
    .filter(
      (r) =>
        r.source === filter.source &&
        (!filter.variant || r.variant === filter.variant) &&
        (!filter.difficulty || r.difficulty === filter.difficulty),
    )
    .sort((a, b) => b.played - a.played || b.id.localeCompare(a.id))
}
/** Each streak is relative to the selected population. Ties end a streak. */
export function matchStats(rows: readonly MatchSummary[], filter: MatchFilter) {
  const games = filterMatches(rows, filter)
  let wins = 0,
    draws = 0,
    streak = 0,
    best = 0
  for (const row of games.reverse()) {
    if (row.outcome === 'win') {
      wins++
      streak++
      best = Math.max(streak, best)
    } else {
      streak = 0
      if (row.outcome === 'draw') draws++
    }
  }
  return {
    games: games.length,
    wins,
    losses: games.length - wins - draws,
    draws,
    streak,
    best,
    winRate: games.length ? wins / games.length : 0,
  }
}

function valid(s: MatchSummary) {
  return (
    !!s &&
    typeof s.id === 'string' &&
    s.id.length > 0 &&
    s.id.length <= 256 &&
    ['public', 'private', 'cpu', 'local'].includes(s.source) &&
    ['win', 'loss', 'draw'].includes(s.outcome) &&
    Number.isSafeInteger(s.played) &&
    s.played >= 0 &&
    s.played <= 8640000000000000 &&
    (s.duration === null || (Number.isFinite(s.duration) && s.duration >= 0)) &&
    Number.isSafeInteger(s.moves) &&
    s.moves >= 0
  )
}
export type MatchHistory<T> = ReturnType<typeof createMatchHistory<T>>
/**
 * Summaries and move logs commit in the same transaction. Reopening a room,
 * repeating a result packet or reimporting an old save never awards a second win.
 */
export function createMatchHistory<T>(game: string) {
  if (!/^[\w.-]{1,100}$/.test(game)) throw TypeError('Invalid game id')
  const name = 'game-history:' + game + ':1'
  const prefix = name + ':'
  let opening: Promise<IDBDatabase | null> | undefined
  const memory = new Map<string, CompletedMatch<T>>()
  const listeners = new Set<() => void>()
  let volatile = false
  function open(): Promise<IDBDatabase | null> {
    return (opening ??= new Promise((resolve) => {
      try {
        const req = indexedDB.open(name, 1)
        req.onupgradeneeded = () => {
          req.result.createObjectStore('games')
          req.result.createObjectStore('logs')
        }
        req.onsuccess = () => {
          const db = req.result
          db.onversionchange = () => {
            db.close()
            opening = undefined
          }
          resolve(db)
        }
        req.onerror = req.onblocked = () => resolve(null)
      } catch {
        resolve(null)
      }
    }))
  }
  function fallback() {
    const all = new Map(memory)
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i)
        if (!key?.startsWith(prefix)) continue
        try {
          const item = JSON.parse(localStorage.getItem(key) ?? 'null')
          if (valid(item)) all.set(item.id, item)
        } catch {
          /* Skip only the corrupt entry. */
        }
      }
    } catch {
      volatile = true
    }
    return all
  }
  function backup(item: CompletedMatch<T>) {
    try {
      const key = prefix + item.id
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(item))
    } catch {
      volatile = true
      memory.set(item.id, item)
    }
  }
  async function write(items: CompletedMatch<T>[]) {
    const db = await open()
    if (!db) {
      items.forEach(backup)
      return
    }
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(['games', 'logs'], 'readwrite')
        tx.oncomplete = () => resolve()
        tx.onabort = () => reject(tx.error)
        const games = tx.objectStore('games'),
          logs = tx.objectStore('logs')
        for (const { replay, ...s } of items) {
          const check = games.getKey(s.id)
          check.onsuccess = () => {
            if (check.result !== undefined) return
            try {
              if (replay !== undefined) logs.add(replay, s.id)
              games.add(s, s.id)
            } catch {
              tx.abort()
            }
          }
        }
      })
    } catch {
      items.forEach(backup)
    }
  }
  let pending = Promise.resolve()
  function importMatches(input: readonly CompletedMatch<T>[]) {
    const seen = new Set<string>()
    const items = input
      .filter((s) => {
        if (!valid(s) || seen.has(s.id)) return false
        seen.add(s.id)
        return true
      })
      .map(
        ({
          id,
          played,
          duration,
          moves,
          source,
          outcome,
          reason,
          difficulty,
          variant,
          seat,
          replay,
        }) => ({
          id,
          played,
          duration,
          moves,
          source,
          outcome,
          reason,
          difficulty,
          variant,
          seat,
          replay,
        }),
      )
    if (!items.length) return pending
    pending = pending.then(() => write(items))
    return pending.then(() => {
      for (const update of listeners) update()
    })
  }
  async function read<R>(store: string, id?: string): Promise<R | undefined> {
    await pending
    const db = await open()
    if (!db) return
    try {
      return await new Promise<R>((resolve, reject) => {
        const table = db.transaction(store).objectStore(store)
        const req = id === undefined ? table.getAll() : table.get(id)
        req.onsuccess = () => resolve(req.result)
        req.onerror = () => reject(req.error)
      })
    } catch {
      volatile = true
    }
  }
  return {
    record: (item: CompletedMatch<T>) => importMatches([item]),
    importMatches,
    async list(): Promise<MatchSummary[]> {
      const rows = await read<MatchSummary[]>('games')
      const all = new Map<string, MatchSummary>()
      for (const { replay: _, ...s } of fallback().values()) all.set(s.id, s)
      for (const s of rows ?? []) if (valid(s)) all.set(s.id, s)
      return Array.from(all.values()).sort((a, b) => b.played - a.played)
    },
    async replay(id: string) {
      return (await read<T>('logs', id)) ?? fallback().get(id)?.replay
    },
    get temporary() {
      return volatile
    },
    subscribe(update: () => void) {
      listeners.add(update)
      return () => {
        listeners.delete(update)
      }
    },
  }
}
