'use client'
import { registerBackLayer } from './navigation.js'
import { useEffect, useMemo, useState, useRef, type ReactNode } from 'react'
import {
  filterMatches,
  matchStats,
  type MatchHistory,
  type MatchSource,
  type MatchSummary,
} from './history.js'
import { historyLabels } from './matchlabels.js'
export { historyLabels } from './matchlabels.js'
export function useHistoryLocale() {
  const [locale, set] = useState('en')
  useEffect(() => {
    const el = document.documentElement
    const read = () => set(el.lang || 'en')
    read()
    const observer = new window.MutationObserver(read)
    observer.observe(el, { attributes: true, attributeFilter: ['lang'] })
    return () => observer.disconnect()
  }, [])
  return locale
}
export type HistoryProps<T> = {
  history: MatchHistory<T>
  difficulties?: readonly string[]
  variants?: readonly string[]
  /** Defaults to true. Disable to omit friend games and mixed legacy online totals. */
  friends?: boolean
  local?: boolean
  initial?: MatchSource
  renderBoard: (replay: T, step: number, summary: MatchSummary) => ReactNode
  legacy?: { cpu: number[]; online: number[]; best: number }
}
const styles = `
.match-log{font-family:inherit;color:var(--log-ink,inherit);text-align:start;font-size:clamp(.85rem,2.8vw,1rem);line-height:1.32;letter-spacing:normal;width:100%;min-width:0;box-sizing:border-box;display:grid;grid-template-columns:minmax(0,1fr);gap:.8em}
.match-log *{box-sizing:border-box}
.match-log button,.match-log select{font:inherit;letter-spacing:inherit;cursor:pointer;min-width:0;max-width:100%;padding:.55em .6em;line-height:1.22;min-height:2.6em;border:1px solid var(--log-edge,#8887);border-radius:var(--log-r,8px);box-shadow:none;color:inherit;background:var(--log-card,#8881);white-space:normal;overflow-wrap:anywhere;text-shadow:none;transition:background .14s}
.match-log button:hover:not(:disabled),.match-log button:focus-visible{outline:2px solid var(--log-accent,currentColor);outline-offset:-2px}
.match-log button:disabled{opacity:.47;cursor:default}
.match-log .ml-tabs{display:grid;grid-auto-columns:minmax(0,1fr);grid-auto-flow:column;gap:4px}
.match-log .ml-tabs button{padding:.55em .18em;font-weight:bold;font-size:.91em}
.match-log .ml-tabs [aria-pressed=true],.match-log .ml-play{color:var(--log-active-ink,white);background:var(--log-active,#264359);border-color:var(--log-accent,transparent)}
.match-log .ml-filters,.match-log .ml-pager,.match-log .ml-controls,.match-log .ml-between{display:flex;align-items:center;justify-content:space-between;gap:.45em}
.match-log .ml-filters label{display:flex;flex:1;flex-wrap:wrap;gap:.18em .5em;align-items:center;min-width:0;font-size:.9em}
.match-log select{flex:1;min-width:min(100%,6em);padding:.25em}
.match-log option{color:black;background:white}
.match-log .ml-score{display:flex;align-items:center;gap:1em;justify-content:space-around;padding:.9em .65em;border-radius:var(--log-r,8px);border:1px solid var(--log-edge,#8887);background:var(--log-card,#8881)}
.match-log .ml-ring{display:grid;place-items:center;border-radius:50%;width:5.5em;aspect-ratio:1;flex-shrink:0;direction:ltr}
.match-log .ml-ring b{border-radius:50%;background:var(--log-solid,#222);color:var(--log-ring-ink,#fff);width:87%;aspect-ratio:1;display:grid;place-items:center;font-size:1.25em;font-variant-numeric:tabular-nums}
.match-log .ml-rate{display:grid;justify-items:center;gap:.2em;text-align:center}
.match-log .ml-figures{flex:1;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.52em;text-align:center}
.match-log .ml-figures b{display:block;color:var(--log-accent,inherit);font-size:1.26em;line-height:1.08}
.match-log small{font:inherit;font-size:.83em;opacity:.88;display:block;line-height:1.25;overflow-wrap:anywhere}
.match-log .ml-list{display:grid;gap:.36em}
.match-log .ml-match{display:grid;grid-template-columns:minmax(0,1fr) auto 1em;align-items:center;gap:.6em;text-align:start;padding:.62em .7em;width:100%}
.match-log time{display:block;font-size:.83em;opacity:.87}
.match-log .ml-match em{font-style:normal;font-weight:bold;font-size:.94em;text-align:end}
.match-log [data-result=win]{color:var(--log-win,inherit)}
.match-log [data-result=loss]{color:var(--log-loss,inherit)}
.match-log .ml-title{font-weight:800;font-size:1.04em}
.match-log .ml-legacy{font-size:.87em;padding:.68em;border:1px dashed var(--log-edge,#8887);border-radius:var(--log-r,8px)}
.match-log summary{cursor:pointer}
.match-log .ml-empty{padding:1.2em .3em;text-align:center;font-size:.94em}
.match-log .ml-controls{direction:ltr;justify-content:center}
.match-log .ml-controls button{font-size:1.05em;min-width:2.55em}
.match-log .ml-controls input{width:100%;min-width:1em;height:30px;accent-color:var(--log-accent,currentColor);cursor:pointer}
.match-log .ml-frame{margin:auto;width:min(100%,48dvh,420px);direction:ltr}
@container (max-width:350px){.match-log .ml-tabs{grid-template-columns:1fr 1fr;grid-auto-flow:row}.match-log .ml-score{gap:.3em}}
`
function duration(s: number) {
  const n = Math.round(s)
  return Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0')
}
/** Optional browser view. Supply the board renderer and skin the --log-* properties in game CSS. */
export function MatchHistoryPanel<T>({
  history,
  variants = [],
  difficulties = [],
  initial = 'cpu',
  friends = true,
  local,
  renderBoard,
  legacy,
}: HistoryProps<T>) {
  const locale = useHistoryLocale()
  const t = historyLabels(locale)
  const [rows, setRows] = useState<MatchSummary[]>([])
  const [loading, setLoading] = useState(true)
  const sources: MatchSource[] = ['cpu', 'public']
  if (friends) sources.push('private')
  if (local) sources.push('local')
  const [selected, choose] = useState<MatchSource>(initial)
  const source = sources.includes(selected) ? selected : 'cpu'
  const [difficulty, level] = useState('')
  const [variant, mode] = useState('')
  const [page, go] = useState(0)
  const [current, show] = useState<MatchSummary>()
  const active = current?.source === source ? current : undefined
  const [log, loaded] = useState<{ data: T | undefined }>()
  const [step, seek] = useState(0)
  const [playing, play] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let serial = 0
    const refresh = () => {
      const id = ++serial
      void history.list().then((all) => {
        if (serial === id) {
          setRows(all)
          setLoading(false)
        }
      })
    }
    const off = history.subscribe(refresh)
    refresh()
    window.addEventListener('focus', refresh)
    return () => {
      serial++
      off()
      window.removeEventListener('focus', refresh)
    }
  }, [history])
  useEffect(() => {
    let current = true
    if (active)
      void history.replay(active.id).then((data) => {
        if (current) loaded({ data })
      })
    return () => {
      current = false
    }
  }, [active, history])
  useEffect(() => {
    if (!active || !playing) return
    if (step >= active.moves) {
      play(false)
      return
    }
    const timer = setTimeout(() => seek(step + 1), 760)
    return () => clearTimeout(timer)
  }, [playing, step, active])
  function select(row?: MatchSummary) {
    play(false)
    seek(0)
    loaded(undefined)
    show(row)
    box.current?.scrollIntoView?.({ block: 'start' })
  }
  useEffect(() => {
    if (active && typeof window !== 'undefined') return registerBackLayer(() => select())
  }, [active])
  function move(n: number) {
    seek(n)
    play(false)
  }
  const { games, totals } = useMemo(() => {
    const filter = { source, difficulty: difficulty || undefined, variant: variant || undefined }
    return { games: filterMatches(rows, filter), totals: matchStats(rows, filter) }
  }, [rows, source, difficulty, variant])
  const rate = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 }).format(
    totals.winRate,
  )
  const date = new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
  const label = (k: string) => (/^\d+$/.test(k) ? (k === '0' ? t('off') : duration(+k)) : t(k))
  const description = (r: MatchSummary) =>
    [t(r.source), r.difficulty && label(r.difficulty), r.variant && label(r.variant)]
      .filter(Boolean)
      .join(' · ')
  const result = (r: MatchSummary) =>
    r.source === 'local' && r.outcome !== 'draw'
      ? t('side') + ' ' + (r.outcome === 'win' ? 1 : 2) + ' · ' + t('win')
      : t(r.outcome)
  const picker = (key: string, opts: readonly string[], v: string, set: (v: string) => void) => (
    <label>
      {t(key)}
      <select
        value={v}
        onChange={(e) => {
          set(e.target.value)
          go(0)
        }}
      >
        <option value="">{t('all')}</option>
        {opts.map((k) => (
          <option value={k} key={k}>
            {label(k)}
          </option>
        ))}
      </select>
    </label>
  )
  const size = 8
  return (
    <div
      style={{ containerType: 'inline-size', width: '100%' }}
      translate="no"
      data-language-ignore=""
    >
      <style>{styles}</style>
      <div className="match-log" ref={box}>
        {history.temporary && <small role="status">{t('temporary')}</small>}
        {active ? (
          <div className="match-log">
            <div className="ml-between">
              <button onClick={() => select()}>{t('back')}</button>
              <b>{description(active)}</b>
            </div>
            <div className="ml-between">
              <time>
                {date.format(active.played)}{' '}
                {active.duration !== null && <bdi>{duration(active.duration)}</bdi>}
              </time>
              <strong data-result={active.outcome}>
                {result(active)}
                {active.reason && ' · ' + t(active.reason)}
              </strong>
            </div>
            {!log ? (
              '…'
            ) : log.data === undefined ? (
              <div className="ml-empty">{t('unavailable')}</div>
            ) : (
              <>
                <div className="ml-frame">{renderBoard(log.data, step, active)}</div>
                <div className="ml-between">
                  <b>
                    {t('move')}{' '}
                    <bdi>
                      {step} / {active.moves}
                    </bdi>
                  </b>
                  {active.moves > 0 && (
                    <button
                      className="ml-play"
                      onClick={() => {
                        if (step === active.moves) seek(0)
                        play(!playing)
                      }}
                    >
                      {t(playing ? 'pause' : 'play')}
                    </button>
                  )}
                </div>
                <div className="ml-controls">
                  <button
                    aria-label={t('previous')}
                    disabled={step === 0}
                    onClick={() => move(step - 1)}
                  >
                    ‹
                  </button>
                  <input
                    type="range"
                    aria-label={t('move')}
                    min={0}
                    max={active.moves}
                    value={step}
                    onChange={(e) => move(Number(e.target.value))}
                  />
                  <button
                    aria-label={t('next')}
                    disabled={step === active.moves}
                    onClick={() => move(step + 1)}
                  >
                    ›
                  </button>
                </div>
              </>
            )}
          </div>
        ) : (
          <>
            <div className="ml-tabs">
              {sources.map((k) => (
                <button
                  key={k}
                  aria-pressed={source === k}
                  onClick={() => {
                    choose(k)
                    level('')
                    mode('')
                    go(0)
                  }}
                >
                  {t(k)}
                </button>
              ))}
            </div>
            {(!!variants.length || (source === 'cpu' && !!difficulties.length)) && (
              <div className="ml-filters">
                {source === 'cpu' &&
                  !!difficulties.length &&
                  picker('level', difficulties, difficulty, level)}
                {!!variants.length && picker('mode', variants, variant, mode)}
              </div>
            )}
            {source === 'local' && <small>{t('side')} 1</small>}
            <div className="ml-score">
              <div className="ml-rate">
                <span
                  className="ml-ring"
                  style={{
                    background:
                      'conic-gradient(var(--log-win, teal) ' +
                      totals.winRate * 100 +
                      '%,var(--log-edge,#8887) 0)',
                  }}
                >
                  <b>{rate}</b>
                </span>
                <small>{t('rate')}</small>
              </div>
              <div className="ml-figures">
                {(['games', 'wins', 'losses', 'draws', 'streak', 'best'] as const).map((k) => (
                  <span key={k}>
                    <b>{totals[k]}</b>
                    <small>{t(k)}</small>
                  </span>
                ))}
              </div>
            </div>
            <div className="ml-between">
              <span className="ml-title">{t('history')}</span>
              <small>{t('replay')} ▷</small>
            </div>
            <div className="ml-list">
              {games.slice(page * size, (page + 1) * size).map((r) => (
                <button className="ml-match" key={r.id} onClick={() => select(r)}>
                  <span>
                    <b>{description(r)}</b>
                    <time>
                      {date.format(r.played)}
                      {r.duration !== null && (
                        <>
                          {' '}
                          · <bdi>{duration(r.duration)}</bdi>
                        </>
                      )}
                    </time>
                  </span>
                  <span>
                    <em data-result={r.outcome}>{result(r)}</em>
                    <small>{r.reason ? t(r.reason) : t('move') + ' · ' + r.moves}</small>
                  </span>
                  <span aria-hidden="true">▷</span>
                </button>
              ))}
              {!games.length && <div className="ml-empty">{loading ? '…' : t('empty')}</div>}
            </div>
            {games.length > size && (
              <div className="ml-pager">
                <button disabled={page === 0} onClick={() => go(page - 1)}>
                  {t('newer')}
                </button>
                <bdi>
                  {page + 1}/{Math.ceil(games.length / size)}
                </bdi>
                <button disabled={(page + 1) * size >= games.length} onClick={() => go(page + 1)}>
                  {t('older')}
                </button>
              </div>
            )}
            {legacy && !!(legacy.cpu[1] || (friends && (legacy.online[1] || legacy.best))) && (
              <details className="ml-legacy">
                <summary>{t('legacy')}</summary>
                <div>
                  {t('cpu')} · {t('wins')} {legacy.cpu[0]} / {legacy.cpu[1]}
                </div>
                {friends && (
                  <>
                    <div>
                      {t('public')} · {t('wins')} {legacy.online[0]} / {legacy.online[1]}
                    </div>
                    <div>
                      {t('best')} · {legacy.best}
                    </div>
                    <small>{t('mixed')}</small>
                  </>
                )}
              </details>
            )}
          </>
        )}
      </div>
    </div>
  )
}
