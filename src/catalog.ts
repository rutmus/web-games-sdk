/** Per-language game text. Sources and replacements are plain text, never markup. */
export interface Catalog {
  labels: Record<string, string>
  templates?: Record<string, string>
  /** Opt in to composing adjacent known labels, units, punctuation and numbers. */
  compose?: boolean
}

export function checkPath(path: string) {
  if (
    typeof path !== 'string' ||
    !/^\/[a-zA-Z0-9._/-]*\{lang\}[a-zA-Z0-9._/-]*\.json$/.test(path) ||
    path.includes('//') ||
    path.includes('..')
  )
    throw TypeError('Use a local JSON path with {lang}')
}
export const normalize = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase()
const slots = /\{(\d)\}/g
const pattern = (s: string) =>
  Array.from(s.matchAll(slots), (m) => m[1])
    .sort()
    .join('')
function escape(s: string) {
  return s.replace(/[.*+?^$()|[\]\\]/g, '\\$&')
}
export function compileCatalog(raw: Catalog, base: Map<string, string>) {
  if (!raw || typeof raw.labels !== 'object' || !raw.labels || Array.isArray(raw.labels))
    throw TypeError('Invalid labels')
  if (
    raw.templates !== undefined &&
    (!raw.templates || typeof raw.templates !== 'object' || Array.isArray(raw.templates))
  )
    throw TypeError('Invalid templates')
  const labels = new Map(base)
  for (const [key, value] of Object.entries(raw.labels)) {
    if (!key.trim() || typeof value !== 'string' || !value.trim()) throw TypeError('Invalid label')
    labels.set(normalize(key), value)
  }
  // A numeric placeholder accepts one number, with optional thousands/decimal separators.
  // Keep templates anchored and reject adjacent captures to bound the cost of a mismatch.
  const rules = Object.entries(raw.templates ?? {}).map(([source, target]) => {
    const key = normalize(source),
      indices = Array.from(key.matchAll(slots), (m) => m[1]!)
    if (
      typeof target !== 'string' ||
      indices.length < 1 ||
      indices.length > 6 ||
      new Set(indices).size !== indices.length ||
      pattern(source) !== pattern(target) ||
      /\}[\d.,\s]*\{/.test(key)
    )
      throw TypeError('Invalid numeric template')
    const parts = key.split(/\{\d\}/)
    const regex = new RegExp('^' + parts.map(escape).join('([0-9]+(?:[.,][0-9]+)*)') + '$')
    return { regex, indices, target }
  })
  // Index by the first word. Try the longest game-specific phrase first.
  const fragments = new Map<string, string[]>()
  if (raw.compose)
    for (const key of labels.keys()) {
      const k = key.match(/^[a-z]+/)?.[0]
      if (!k || key.length > 700) continue
      const group = fragments.get(k) ?? []
      group.push(key)
      fragments.set(k, group)
    }
  for (const group of fragments.values()) group.sort((a, b) => b.length - a.length)
  return (source: string) => {
    const exact = labels.get(source)
    if (exact) return exact
    if (/\d/.test(source)) {
      for (const rule of rules) {
        const m = rule.regex.exec(source)
        if (m) return rule.target.replace(slots, (_, n: string) => m[rule.indices.indexOf(n) + 1]!)
      }
    }
    if (!raw.compose || !/[a-z]/.test(source) || /[<>{}@]|https?:|www\./.test(source)) return
    // If any word is unknown, preserve the original sentence, including capitalization.
    const word = /[a-z]+/g
    let end = 0,
      result = ''
    for (let m = word.exec(source); m; m = word.exec(source)) {
      const at = m.index
      const match = fragments
        .get(m[0])
        ?.find((k) => source.startsWith(k, at) && !/[a-z]/.test(source[at + k.length] ?? ''))
      if (!match) return
      result += source.slice(end, at) + labels.get(match)!
      word.lastIndex = end = at + match.length
    }
    if (end) return result + source.slice(end)
  }
}
