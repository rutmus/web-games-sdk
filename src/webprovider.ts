import type { AnalyticsProvider, AnalyticsEvent } from './providers.js'

type Client = {
  capture: (name: string, props: object, opts: object) => unknown
  onSessionId?: (callback: (id: string) => void) => () => void
  sessionRecordingStarted?: () => boolean
  stopSessionRecording?: () => void
}
type Ingest = { host: string; token: string }
/** No imports from posthog-js until the host explicitly selects this provider.
 * The CLI copies the pinned browser distribution from the consumer's install.
 */
export function postHogBrowser(
  config: Ingest,
  load?: (
    replay: boolean,
  ) => Promise<{ default: { init: (key: string, settings: any, name: string) => Client } }>,
): AnalyticsProvider {
  const { host, token } = config
  const origin = new URL(host)
  if (origin.protocol !== 'https:' || origin.origin !== host || !token)
    throw Error('Invalid ingestion settings')
  return (scope) => {
    const standard = scope.level === 'standard'
    const active = () => !scope.signal.aborted && scope.active()
    // Never start a replay on an invite URL or a private fragment.
    const replay = !standard && scope.replay === true && !location.search && !location.hash
    let clientRef: Client | undefined, unsubscribe: (() => void) | undefined
    let timer: ReturnType<typeof setTimeout> | undefined
    function stop() {
      clearTimeout(timer)
      unsubscribe?.()
      unsubscribe = undefined
      clientRef?.stopSessionRecording?.()
      clientRef = undefined
    }
    if (replay) scope.signal.addEventListener('abort', stop, { once: true })
    let pending: Promise<Client> | undefined
    let sending: AnalyticsEvent | undefined
    function initialize() {
      const source =
        (globalThis.location?.origin ?? '') +
        (replay ? '/game-posthog-replay.js' : '/game-posthog-client.js')
      return (load ? load(replay) : import(/* @vite-ignore */ source)).then(({ default: ph }) => {
        if (!active()) throw Error('Revoked')
        const client = ph.init(
          token,
          {
            api_host: host,
            persistence: 'memory',
            disable_persistence: !replay,
            person_profiles: 'never',
            autocapture: false,
            capture_pageview: false,
            capture_pageleave: false,
            disable_session_recording: !replay,
            ...(replay
              ? {
                  cross_subdomain_cookie: false,
                  enable_recording_console_log: false,
                  capture_heatmaps: false,
                  capture_dead_clicks: false,
                  session_recording: {
                    maskAllInputs: true,
                    maskTextSelector: '*',
                    blockSelector:
                      'form,input,textarea,select,iframe,video,img[src^="blob:"],img[src^="data:"],a[href*="room=" i],[contenteditable],[data-private],.ph-no-capture,[data-game-invitation],dialog,[role="dialog"],[class*="feedback" i],[id*="feedback" i],[class*="chat" i],[class*="room" i],[class*="nickname" i],[class*="player-name" i],canvas:not([data-replay-board])',
                    recordHeaders: false,
                    recordBody: false,
                    recordCrossOriginIframes: false,
                    maskCapturedNetworkRequestFn: () => null,
                    captureCanvas: { recordCanvas: true, canvasFps: 3, canvasQuality: '0.4' },
                    canvasCapture: {
                      resolutionScale: 0.6,
                      maskRegionsFn: (canvas: HTMLCanvasElement) =>
                        canvas.matches('canvas[data-replay-board]') ? [] : null,
                    },
                  },
                }
              : {}),
            disable_surveys: true,
            advanced_disable_flags: !replay,
            advanced_disable_decide: !replay,
            advanced_disable_feature_flags: true,
            disable_external_dependency_loading: true,
            capture_performance: false,
            capture_exceptions: false,
            request_batching: false,
            save_referrer: false,
            store_google: false,
            disable_compression: true,
            ...(standard
              ? { cookieless_mode: 'always' }
              : { bootstrap: { distinctID: scope.visitor, isIdentifiedID: false } }),
            before_send: (data: { event: string; properties: Record<string, unknown> }) => {
              // Forward only the explicit call. Drop SDK additions including URL and DOM context.
              if (!active()) return null
              if (replay && data.event === '$snapshot') {
                if (location.search || location.hash) {
                  queueMicrotask(stop)
                  return null
                }
                return clientRef ? data : null
              }
              if (!sending || data.event !== sending.name) return null
              const properties: Record<string, unknown> = {
                ...sending.properties,
                token,
                $process_person_profile: false,
                $ip: null,
                $geoip_disable: true,
              }
              if (standard) {
                for (const key of [
                  'distinct_id',
                  '$device_id',
                  '$session_id',
                  '$window_id',
                  '$user_id',
                ])
                  delete properties[key]
                // Use the SDK's own sentinel and mode marker, never a generated or game identifier.
                if (data.properties.distinct_id === '$posthog_cookieless')
                  properties.distinct_id = data.properties.distinct_id
                if (data.properties.$cookieless_mode === true) properties.$cookieless_mode = true
              } else {
                properties.distinct_id = scope.visitor
                properties.$session_id = replay ? data.properties.$session_id : scope.session
              }
              return { event: data.event, properties }
            },
          },
          'game_' + scope.game.replaceAll('-', '_') + '_' + crypto.randomUUID().replaceAll('-', ''),
        )
        if (replay) {
          clientRef = client
          if (!active()) {
            stop()
            throw Error('Revoked')
          }
          let previous = ''
          // Use the native session id for both the trigger and subsequent game events.
          const consent = (id: string) => {
            if (!id || previous === id || !active()) return
            previous = id
            clearTimeout(timer)
            // The event filter starts listening only after the remote project
            // config arrives. An event emitted during init can be lost.
            let delay = 50
            function trigger() {
              if (!active() || client !== clientRef || previous !== id) return
              if (location.search || location.hash) return stop()
              if (!client.sessionRecordingStarted?.()) {
                if (delay <= 16000) timer = setTimeout(trigger, delay)
                delay *= 2
                return
              }
              try {
                sending = { name: 'game_replay_consent', properties: { site: scope.game } }
                client.capture(sending.name, sending.properties, { send_instantly: true })
              } catch {
              } finally {
                sending = undefined
              }
            }
            queueMicrotask(trigger)
          }
          unsubscribe = client.onSessionId?.(consent)
        }
        return client
      })
    }
    return {
      async capture(event) {
        if (!active()) return
        try {
          const client = await (pending ??= initialize())
          if (!active()) return
          sending = event
          client.capture(event.name, event.properties, { send_instantly: true })
        } catch {
          pending = undefined
        } finally {
          sending = undefined
        }
      },
      dispose() {
        stop()
        pending = undefined
        sending = undefined
      },
    }
  }
}
