import type { Snapshot } from './server.js'
import { localPath } from './options.js'

export class RoomError extends Error {
  constructor(public readonly status: number) {
    super('Room request failed (' + status + ')')
  }
}

/** Serial polling with bounded backoff. Writes are never retried automatically. */
export function roomClient<View, Action = unknown>(
  url: string,
  options: { headers?: () => HeadersInit; request?: typeof fetch; interval?: number } = {},
) {
  localPath(url)
  const interval = Math.min(30000, Math.max(250, options.interval ?? 1200))
  let latest = -1
  async function send(body?: string, signal?: AbortSignal): Promise<Snapshot<View>> {
    const headers = new Headers(options.headers?.())
    if (body !== undefined) headers.set('content-type', 'application/json')
    const timeout = AbortSignal.timeout(10000)
    const response = await (options.request ?? fetch)(url, {
      method: body === undefined ? 'GET' : 'POST',
      headers,
      body,
      mode: 'same-origin',
      credentials: 'same-origin',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
      cache: 'no-store',
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    })
    if (!response.ok) throw new RoomError(response.status)
    const result = (await response.json()) as Snapshot<View>
    if (!Number.isSafeInteger(result?.version) || result.version < 0 || !('state' in result))
      throw new RoomError(502)
    latest = Math.max(latest, result.version)
    return result
  }
  const read = (signal?: AbortSignal) => send(undefined, signal)
  function subscribe(onChange: (row: Snapshot<View>) => void, onError?: (error: unknown) => void) {
    let last = -1,
      failures = 0,
      timer: ReturnType<typeof setTimeout> | undefined
    const controller = new AbortController()
    const stop = () => {
      controller.abort()
      clearTimeout(timer)
    }
    async function poll() {
      let row: Snapshot<View> | undefined
      try {
        row = await read(controller.signal)
        failures = 0
      } catch (error) {
        if (controller.signal.aborted) return
        failures++
        onError?.(error)
        if (error instanceof RoomError && [401, 403, 404, 410].includes(error.status)) return
      }
      if (controller.signal.aborted) return
      if (row && row.version >= latest && row.version > last) {
        last = row.version
        onChange(row)
      }
      if (!controller.signal.aborted)
        timer = setTimeout(poll, Math.min(30000, interval * 2 ** Math.min(6, failures)))
    }
    void poll()
    return stop
  }
  return {
    read,
    subscribe,
    act: (action: Action, version: number) => send(JSON.stringify({ action, version })),
  }
}
