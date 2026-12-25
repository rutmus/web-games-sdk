import { createSaveSlot } from './saves.js'
import type { StorageBackend } from './services.js'
export { badgeLabels } from './badges.js'
export type { BadgeOptions, BadgeLabels } from './badges.js'
export { mountAchievements, achievementLabels } from './medals.js'
export type { AchievementUIOptions, AchievementLabels } from './medals.js'

export type Rule = 'max' | 'min' | 'count' | 'streak' | 'cumulative' | 'unique' | 'boolean'
export type Sample = number | boolean | string
export interface AchievementDefinition {
  id: string
  metric: string
  rule: Rule
  tiers: readonly number[]
  rewards?: readonly (string | null)[]
}
export interface AchievementOptions {
  gameId: string
  definitions: readonly AchievementDefinition[]
  storage?: StorageBackend
  defaultPin?: string
}
export interface Unlock {
  id: string
  tier: number
  target: number
  reward?: string
}
interface Entry {
  value: number | null
  tier: number
  keys?: string[]
  streak?: number
}
interface State {
  entries: Record<string, Entry>
  featured?: string | null
  pin: string | null
  runs: string[]
}
const rules: Rule[] = ['max', 'min', 'count', 'streak', 'cumulative', 'unique', 'boolean']
const safeId = (s: string) => typeof s === 'string' && /^[a-z0-9][a-z0-9_.-]{0,95}$/i.test(s)
const number = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0
const validStrings = (v: unknown): v is string[] =>
  Array.isArray(v) && v.every((x) => typeof x === 'string')
function valid(s: unknown): s is State {
  const v = s as State
  return (
    !!v &&
    (v.pin === null || safeId(v.pin)) &&
    (v.featured == null || safeId(v.featured)) &&
    validStrings(v.runs) &&
    !!v.entries &&
    typeof v.entries === 'object' &&
    !Array.isArray(v.entries) &&
    Object.entries(v.entries).every(
      ([k, r]) =>
        safeId(k) &&
        !!r &&
        (r.value === null || number(r.value)) &&
        Number.isSafeInteger(r.tier) &&
        r.tier >= 0 &&
        (r.keys === undefined || validStrings(r.keys)) &&
        (r.streak === undefined || number(r.streak)),
    )
  )
}
const empty = (): Entry => ({ value: null, tier: 0 })
function check(rule: Rule, sample: Sample) {
  if (rule === 'boolean' || rule === 'streak') return typeof sample === 'boolean'
  if (rule === 'count') return sample === true
  if (rule === 'unique')
    return typeof sample === 'string' && sample.length > 0 && sample.length <= 256
  return number(sample)
}
export function createAchievements({
  gameId,
  definitions,
  storage,
  defaultPin,
}: AchievementOptions) {
  if (!safeId(gameId) || !definitions.length) throw Error('Invalid achievement options')
  const defs = new Map<string, AchievementDefinition>()
  for (const d of definitions) {
    if (
      !safeId(d.id) ||
      !safeId(d.metric) ||
      defs.has(d.id) ||
      !rules.includes(d.rule) ||
      !d.tiers.length ||
      d.tiers.some(
        (n, i) =>
          !number(n) ||
          n === 0 ||
          (i > 0 && (d.rule === 'min' ? n >= d.tiers[i - 1]! : n <= d.tiers[i - 1]!)) ||
          (['count', 'unique', 'streak'].includes(d.rule) && !Number.isSafeInteger(n)),
      ) ||
      (d.rule === 'boolean' && (d.tiers.length !== 1 || d.tiers[0] !== 1))
    )
      throw Error('Invalid achievement: ' + d.id)
    defs.set(d.id, { ...d, tiers: [...d.tiers], rewards: d.rewards?.slice() })
  }
  const def = (id: string) => {
    const d = defs.get(id)
    if (!d) throw Error('Unknown achievement: ' + id)
    return d
  }
  if (defaultPin !== undefined) def(defaultPin)
  const slot = createSaveSlot<State>({ key: gameId + ':achievements', version: 1, storage, valid })
  const blank = (): State => ({ entries: {}, pin: defaultPin ?? null, runs: [] })
  const initial = slot.read()
  let state = 'data' in initial ? initial.data : blank()
  let durable = initial.status === 'missing' || 'data' in initial
  let revision = 0,
    token = 0,
    live = false
  const current = new Map<string, number>()
  const changed = new Set<() => void>()
  const listeners = new Set<(e: Unlock) => void>()
  let recent: Unlock[] = []
  const publish = () => {
    revision++
    for (const f of changed) f()
  }
  const record = (s: State, id: string) => (Object.hasOwn(s.entries, id) ? s.entries[id]! : empty())
  function refresh() {
    if (!durable) return
    const snap = slot.read()
    if ('data' in snap) {
      state = snap.data
      publish()
    }
  }
  // Reload at the point of the write so a second tab can advance an independent goal.
  // Never overwrite an invalid or newer format. Keep playing in memory if writes fail.
  function edit(apply: (s: State) => boolean) {
    const snap = durable ? slot.read() : undefined
    if (snap && 'data' in snap) state = snap.data
    if (!apply(state)) return
    if (snap) durable = 'commit' in snap && snap.commit(state)
    publish()
  }
  function getProgress(id: string) {
    const d = def(id),
      e = record(state, id)
    const tier = Math.min(e.tier, d.tiers.length)
    return {
      id,
      rule: d.rule,
      tier,
      tiers: d.tiers.slice(),
      personalBest: e.value,
      currentRun:
        current.get(id) ?? (d.rule === 'streak' ? (e.streak ?? 0) : d.rule === 'min' ? null : 0),
      nextTarget: d.tiers[tier] ?? null,
      completed: tier === d.tiers.length,
      pinned: state.pin === id,
      featured: state.featured === id && tier > 0,
      rewards: d.rewards?.slice(0, tier).filter((r): r is string => !!r) ?? [],
    }
  }
  function applySample(
    d: AchievementDefinition,
    v: Sample,
    s: State,
    awards: Unlock[],
    seed = false,
  ) {
    const { id, rule, tiers } = d
    const r = record(s, id)
    const last = current.get(id) ?? 0
    const best = r.value ?? 0
    let sample = 0
    switch (rule) {
      case 'unique': {
        r.keys ??= []
        if (r.keys.includes(v as string) || r.keys.length >= tiers.at(-1)!) return false
        r.keys.push(v as string)
        sample = r.keys.length
        break
      }
      case 'count':
        sample = best + 1
        break
      case 'streak':
        sample = r.streak = v ? (r.streak ?? 0) + 1 : 0
        break
      case 'boolean':
        sample = Number(v)
        break
      case 'cumulative':
        sample = best + Math.max(0, Number(v) - last)
        break
      default:
        sample = Number(v)
    }
    if (!seed) current.set(id, rule === 'cumulative' ? Math.max(last, Number(v)) : sample)
    const next = rule === 'min' ? Math.min(r.value ?? Infinity, sample) : Math.max(best, sample)
    if (!number(next)) throw Error('Achievement total overflow')
    const before = r.tier
    while (r.tier < tiers.length) {
      const target = tiers[r.tier]!
      if (rule === 'min' ? next > target : next < target) break
      const reward = d.rewards?.[r.tier]
      r.tier++
      if (!seed) awards.push({ id, tier: r.tier, target, ...(reward ? { reward } : {}) })
    }
    const dirty = r.value !== next || before !== r.tier || rule === 'streak'
    r.value = next
    s.entries[id] = r
    return dirty
  }
  function startRun(runId?: string) {
    if (runId !== undefined && !safeId(runId)) throw Error('Invalid run id')
    const key = ++token
    current.clear()
    recent = []
    let claimed = false,
      blocked = false
    if (runId)
      edit((s) => {
        if (s.runs.includes(runId)) {
          blocked = true
          return false
        }
        s.runs = [...s.runs.slice(-63), runId]
        claimed = true
        return true
      })
    live = !blocked
    publish()
    const seen = new Set<string>()
    function report(metric: string, value: Sample = true, eventId?: string) {
      return reportMany([[metric, value, eventId]])
    }
    // Evaluate all metrics for a single action before touching the save slot.
    function reportMany(
      samples: ReadonlyArray<readonly [metric: string, value: Sample, eventId?: string]>,
    ) {
      if (!live || key !== token || blocked || (runId && !claimed)) return []
      const pending = new Set<string>()
      const batch = samples.flatMap(([metric, value, eventId]) => {
        const goals = Array.from(defs.values()).filter((d) => d.metric === metric)
        if (!goals.length || !goals.every((d) => check(d.rule, value)))
          throw Error('Invalid achievement report: ' + metric)
        if (eventId !== undefined) {
          const k = metric + ':' + eventId
          if (seen.has(k) || pending.has(k)) return []
          pending.add(k)
        }
        return goals.map((goal) => ({ goal, value }))
      })
      if (!batch.length) return []
      for (const k of pending) seen.add(k)
      const awards: Unlock[] = []
      const rev = revision
      edit((s) => {
        let dirty = false
        for (const { goal, value } of batch) if (applySample(goal, value, s, awards)) dirty = true
        recent.push(...awards.map((e) => ({ ...e })))
        return dirty
      })
      if (revision === rev) publish()
      for (const e of awards) for (const f of listeners) f({ ...e })
      return awards
    }
    function finish() {
      if (key !== token || !live) return []
      live = false
      publish()
      return recent.map((e) => ({ ...e }))
    }
    return { report, reportMany, finish, accepted: !blocked }
  }
  return {
    startRun,
    getProgress,
    refresh,
    getAll: () => Array.from(defs.keys(), getProgress),
    getRecentlyUnlocked: () => recent.map((e) => ({ ...e })),
    isRunning: () => live,
    isPersistent: () => durable,
    pin: (id: string | null) => {
      if (id !== null) def(id)
      edit((s) => {
        s.pin = id
        return true
      })
    },
    feature: (id: string | null) => {
      if (id !== null) def(id)
      edit((s) => {
        if (id !== null && record(s, id).tier === 0)
          throw Error('Earn this badge before wearing it')
        if ((s.featured ?? null) === id) return false
        s.featured = id
        return true
      })
    },
    seedBest: (id: string, n: number) => {
      const d = def(id)
      if ((d.rule !== 'max' && d.rule !== 'min') || !number(n))
        throw Error('Only verified records may be imported')
      edit((s) => applySample(d, n, s, [], true))
    },
    onUnlock: (f: (e: Unlock) => void) => {
      listeners.add(f)
      return () => {
        listeners.delete(f)
      }
    },
    subscribe: (f: () => void) => {
      changed.add(f)
      return () => {
        changed.delete(f)
      }
    },
    getRevision: () => revision,
  }
}
export type Achievements = ReturnType<typeof createAchievements>
export type AchievementProgress = ReturnType<Achievements['getProgress']>
