import type { Metric } from './services.js'
import type { Report } from './feedback.js'

export interface Survey {
  id: string
  name: string
  iteration: number | null
  questions: { id: string; question: string }[]
  project: string
  game: string
  site: string
}
export interface Ingest {
  host: string
  token: string
}
type Post = (url: string, options: RequestInit) => Promise<Response>

function endpoint(host: string) {
  const url = new URL(host)
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    url.pathname !== '/'
  )
    throw new TypeError('Expected an HTTPS origin')
  return url.origin + '/i/v0/e/'
}

/** Explicit opt-in for metrics is managed by the caller, e.g. createMetrics. */
export function posthog(config: Ingest, post: Post = (u, o) => fetch(u, o)) {
  return async ({ event, id, properties }: Metric) => {
    if (!config.token) throw new TypeError('Missing project token')
    const response = await post(endpoint(config.host), {
      method: 'POST',
      credentials: 'omit',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
      keepalive: true,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        api_key: config.token,
        event,
        distinct_id: id,
        properties: {
          ...properties,
          $process_person_profile: false,
          $geoip_disable: true,
          $ip: null,
        },
      }),
    })
    if (!response.ok) throw new Error('Metrics delivery failed')
  }
}

export function createSurvey(survey: Survey, origins: readonly string[]) {
  const [category, details] = survey.questions
  if (!category?.id || !details?.id || category.id === details.id || survey.questions.length !== 2)
    throw new TypeError('Expected two distinct survey questions')
  function feedbackEvent(input: unknown, apiKey: string) {
    if (!input || typeof input !== 'object') return null
    const { id, type, message, context, screen, installed } = input as Partial<Report>
    if (
      typeof id !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id) ||
      !(type === 'Feedback' || type === 'Bug report') ||
      typeof message !== 'string' ||
      !message.trim() ||
      message.length > 2000 ||
      typeof context !== 'string' ||
      !/^[a-z0-9 -]{1,60}$/i.test(context) ||
      (type === 'Bug report' &&
        (!(screen === 'portrait' || screen === 'landscape') || typeof installed !== 'boolean'))
    )
      return null
    return {
      api_key: apiKey,
      event: 'survey sent',
      distinct_id: id,
      uuid: id,
      properties: {
        distinct_id: id,
        $process_person_profile: false,
        $geoip_disable: true,
        $ip: null,
        site: survey.site,
        project: survey.project,
        game: survey.game,
        feedback_type: type,
        game_context: context,
        ...(type === 'Bug report' ? { screen_orientation: screen, installed_app: installed } : {}),
        $survey_id: survey.id,
        $survey_name: survey.name,
        $survey_iteration: survey.iteration,
        $survey_submission_id: id,
        $survey_completed: true,
        $survey_questions: survey.questions,
        [`$survey_response_${category!.id}`]: type,
        [`$survey_response_${details!.id}`]: message.trim(),
      },
    }
  }
  async function deliver(input: unknown, config: Ingest, post: Post = (u, o) => fetch(u, o)) {
    if (!config?.token || !config.host) return 503
    const payload = feedbackEvent(input, config.token)
    if (!payload) return 400
    try {
      const response = await post(endpoint(config.host), {
        method: 'POST',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        // Workers reject redirect: 'error'. A manual redirect fails the ok check below.
        redirect: 'manual',
        signal: AbortSignal.timeout(9000),
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (response.status === 429) return 429
      if (!response.ok) return 502
      const ack = await response.json()
      return ack === 1 || ack?.status === 1 || ack?.status === 'Ok' ? 200 : 502
    } catch {
      return 503
    }
  }
  async function receive(request: Request, config: Ingest, post?: Post) {
    const reply = (status: number) =>
      Response.json(
        { accepted: status === 200 },
        { status, headers: { 'Cache-Control': 'no-store' } },
      )
    const origin = request.headers.get('origin')
    if (!origin || !origins.includes(origin) || origin !== new URL(request.url).origin)
      return reply(403)
    if (
      request.method !== 'POST' ||
      request.headers.get('content-type')?.split(';')[0]?.trim() !== 'application/json'
    )
      return reply(415)
    const limit = 16384
    if (Number(request.headers.get('content-length')) > limit) return reply(413)
    if (!request.body) return reply(400)
    let input: unknown
    try {
      const stream = request.body.getReader()
      const decoder = new TextDecoder('utf-8', { fatal: true })
      let length = 0,
        json = ''
      for (;;) {
        const { done, value } = await stream.read()
        if (done) break
        length += value.byteLength
        if (length > limit) {
          void stream.cancel().catch(() => {})
          return reply(413)
        }
        json += decoder.decode(value, { stream: true })
      }
      input = JSON.parse(json + decoder.decode())
    } catch {
      return reply(400)
    }
    return reply(await deliver(input, config, post))
  }
  return { feedbackEvent, deliver, receive }
}
export { postHogBrowser } from './webprovider.js'
