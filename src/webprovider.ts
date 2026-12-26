import type { AnalyticsProvider, AnalyticsEvent } from './providers.js'

type Client = {
  capture: (name: string, props: object, opts: object) => unknown
  stopSessionRecording?: () => void
}
type Ingest = { host: string; token: string }
/** No imports from posthog-js until the host explicitly selects this provider.
 * The CLI copies the pinned browser distribution from the consumer's install.
 */
export function postHogBrowser(
  config: Ingest,
  load?: () => Promise<{ default: { init: (key: string, settings: any, name: string) => Client } }>,
): AnalyticsProvider {
  const { host, token } = config
  const origin = new URL(host)
  if (origin.protocol !== 'https:' || origin.origin !== host || !token)
    throw Error('Invalid ingestion settings')
  return (scope) => {
    const standard = scope.level === 'standard'
    const active = () => !scope.signal.aborted && scope.active()
    let pending: Promise<Client> | undefined
    let sending: AnalyticsEvent | undefined
    function initialize() {
      const source = '/game-posthog-client.js'
      return (load ? load() : import(/* @vite-ignore */ source)).then(({ default: ph }) => {
        if (!active()) throw Error('Revoked')
        return ph.init(
          token,
          {
            api_host: host,
            persistence: 'memory',
            disable_persistence: true,
            person_profiles: 'never',
            autocapture: false,
            capture_pageview: false,
            capture_pageleave: false,
            disable_session_recording: true,
            disable_surveys: true,
            advanced_disable_decide: true,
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
              if (!active() || !sending || data.event !== sending.name) return null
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
                properties.$session_id = scope.session
              }
              return { event: data.event, properties }
            },
          },
          'game_' + scope.game.replaceAll('-', '_') + '_' + crypto.randomUUID().replaceAll('-', ''),
        )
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
        pending = undefined
        sending = undefined
      },
    }
  }
}
