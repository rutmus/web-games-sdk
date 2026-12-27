/** JSON snapshot. The first row is the draw and each later row holds one winner per pair. */
export interface Bracket<T extends string = string> {
  readonly seed: number
  readonly rows: readonly (readonly T[])[]
}

function validSeed(seed: number) {
  return Number.isInteger(seed) && seed >= 0 && seed <= 0xffffffff
}

/** A repeatable stream for game simulation only. Use a different stream for private choices. */
export function tournamentRandom(seed: number, stream = 0) {
  if (!validSeed(seed) || !validSeed(stream))
    throw new RangeError('Expected unsigned 32-bit integers')
  let state = (seed + Math.imul(stream, 0x9e3779b9)) >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let x = Math.imul(state ^ (state >>> 15), state | 1)
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61)
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296
  }
}

function field(value: unknown): value is string[] {
  if (!Array.isArray(value) || value.length < 2 || (value.length & (value.length - 1)) !== 0)
    return false
  for (const id of value) if (typeof id !== 'string' || !id.trim()) return false
  return new Set(value).size === value.length
}

export function drawBracket<T extends string>(entrants: readonly T[], seed: number): Bracket<T> {
  if (!field(entrants)) throw new TypeError('Expected a power of two distinct entrants')
  const random = tournamentRandom(seed)
  const draw = [...entrants]
  for (let i = draw.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[draw[i], draw[j]] = [draw[j]!, draw[i]!]
  }
  return { seed, rows: [draw] }
}

function winnersOf(previous: readonly string[], next: unknown): next is string[] {
  if (!Array.isArray(next) || next.length * 2 !== previous.length) return false
  for (let i = 0; i < next.length; i++)
    if (next[i] !== previous[2 * i] && next[i] !== previous[2 * i + 1]) return false
  return true
}

/** Validate every path before resuming. Supply the original ordered entrants to verify the draw too. */
export function isBracket(value: unknown): value is Bracket
export function isBracket<T extends string>(
  value: unknown,
  entrants: readonly T[],
): value is Bracket<T>
export function isBracket(value: unknown, entrants?: readonly string[]): value is Bracket {
  if (!value || typeof value !== 'object') return false
  const { seed, rows } = value as Bracket
  if (!validSeed(seed) || !Array.isArray(rows) || !field(rows[0])) return false
  if (entrants) {
    if (!field(entrants) || entrants.length !== rows[0].length) return false
    const draw = drawBracket(entrants, seed).rows[0]!
    if (draw.some((id, i) => id !== rows[0]![i])) return false
  }
  for (let i = 1; i < rows.length; i++) if (!winnersOf(rows[i - 1]!, rows[i])) return false
  return true
}

/** Zero-based expected round. Reject stale or duplicate reports and post-final writes. */
export function advanceBracket<T extends string>(
  bracket: Bracket<T>,
  round: number,
  winners: readonly T[],
): Bracket<T> {
  if (
    !isBracket(bracket) ||
    round !== bracket.rows.length - 1 ||
    !winnersOf(bracket.rows[round]!, winners)
  )
    throw new Error('Invalid round or winners')
  return { seed: bracket.seed, rows: [...bracket.rows, [...winners]] }
}
