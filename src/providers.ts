/** No vendor dependencies. A session is invalid as soon as consent changes. */
export type AnalyticsSession = {
  game: string
  active: () => boolean
  signal: AbortSignal
} & (
  | { level: 'standard' }
  | { level: 'advanced'; visitor: string; session: string; returning: boolean; replay?: boolean }
)

export type AnalyticsEvent = {
  name: string
  properties: Readonly<Record<string, string | boolean | number | null | undefined>>
}
export type AnalyticsProvider = (scope: AnalyticsSession) => {
  capture: (event: AnalyticsEvent) => void | Promise<void>
  dispose?: () => void
}
export type CounterProvider = (data: { game: string; action: string }) => void | Promise<void>
export type AnalyticsPolicy = 'off' | 'basic' | 'standard'
/** Only accept a positive match from a trusted deployment policy. Never infer consent. */
export function regionalPolicy(
  country: unknown,
  regions: Readonly<Record<string, AnalyticsPolicy>>,
): AnalyticsPolicy {
  if (
    typeof country !== 'string' ||
    !/^[A-Z]{2}$/.test(country) ||
    country === 'XX' ||
    !Object.hasOwn(regions, country)
  )
    return 'off'
  const level = regions[country]
  return level === 'standard' || level === 'basic' ? level : 'off'
}

/** Separate recording permission. The host owns its persistence and notice. */
export function createReplayControl(
  scope: AnalyticsSession,
  recorder: { start: () => void; stop: () => void },
) {
  let recording = false
  const stop = () => {
    if (recording) {
      recording = false
      recorder.stop()
    }
  }
  scope.signal.addEventListener('abort', stop, { once: true })
  return {
    setConsent(granted: boolean) {
      if (
        granted !== true ||
        scope.level !== 'advanced' ||
        scope.signal.aborted ||
        !scope.active()
      ) {
        stop()
        return false
      }
      if (!recording) {
        recorder.start()
        recording = true
      }
      return true
    },
    stop,
  }
}
