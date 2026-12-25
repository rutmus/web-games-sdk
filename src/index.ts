import { createGameEvents } from './analytics.js'
import { mountPrivacy, type PrivacyOptions, type Privacy } from './privacy.js'
import { mountLifecycle, type LifecycleOptions } from './lifecycle.js'
export * from './player.js'
export * from './analytics.js'
export * from './privacy.js'
export * from './lifecycle.js'
import { createI18n, type I18nOptions } from './i18n.js'
import { mountViewport } from './viewport.js'
import { mountInstaller } from './install.js'
import { gameName, type InstallOptions } from './options.js'
import { mountFeedback, type FeedbackOptions } from './feedback.js'
import {
  createStorage,
  createMetrics,
  createAudio,
  watchErrors,
  supportLink,
  gameLink,
  type MetricSink,
  type StorageBackend,
} from './services.js'

export * from './services.js'
export * from './feedback.js'
export * from './viewport.js'
export * from './install.js'
export * from './client.js'
export type { I18n, I18nOptions, Dictionary, PluralMessage, SharedDictionary } from './i18n.js'
export type { InstallOptions } from './options.js'
export interface GameConfig {
  id: string
  name: string
  /** Save slots are prefixed with id, even when using a custom backend. */
  storage?: StorageBackend
  viewport?: boolean
  i18n?: I18nOptions
  install?: Omit<InstallOptions, 'name'>
  feedback?: Omit<FeedbackOptions, 'name'>
  analytics?: MetricSink
  privacy?: Omit<PrivacyOptions, 'id'>
  lifecycle?: LifecycleOptions
  reportErrors?: boolean
  supportUrl?: string
  /** Optional destination for a game collection or home page. */
  catalogUrl?: string
}

/** Importing the SDK has no side effects. Call init once the DOM is ready. */
export function createGame(config: GameConfig) {
  const name = gameName(config.name)
  const storage = createStorage(config.id, config.storage)
  const { i18n, restore } = createI18n(config.i18n, storage)
  const support = config.supportUrl ? supportLink(config.supportUrl, config.id) : undefined
  const catalog = config.catalogUrl ? gameLink(config.catalogUrl) : undefined
  function link(href?: string) {
    return {
      href,
      open() {
        if (href && typeof window !== 'undefined')
          window.open(href, '_blank', 'noopener,noreferrer')
      },
    }
  }
  const audio = createAudio()
  let privacy: Privacy | undefined
  const analytics = createMetrics(
    config.analytics,
    config.privacy ? () => privacy?.enabled() === true : undefined,
  )
  const events = createGameEvents(analytics)
  const cleanups: (() => void)[] = []
  let mounted = false
  let install: ReturnType<typeof mountInstaller> | undefined
  let feedback: ReturnType<typeof mountFeedback> | undefined
  function destroy() {
    for (const clean of cleanups.splice(0).reverse()) clean()
    install = undefined
    feedback = undefined
    mounted = false
    privacy = undefined
    events.reset()
    analytics.consent(false)
    void audio.destroy().catch(() => {})
  }
  function init() {
    if (mounted || typeof document === 'undefined') return
    try {
      restore()
      if (config.privacy) {
        privacy = mountPrivacy({ ...config.privacy, id: config.id }, () => analytics.consent(false))
        cleanups.push(privacy.destroy)
      }
      if (config.lifecycle) cleanups.push(mountLifecycle(config.lifecycle).destroy)
      if (config.viewport !== false) cleanups.push(mountViewport())
      if (config.install) {
        install = mountInstaller({ ...config.install, name }, i18n)
        cleanups.push(install.destroy)
      }
      if (config.feedback) {
        feedback = mountFeedback({ ...config.feedback, name }, i18n)
        cleanups.push(feedback.destroy)
      }
      if (config.reportErrors)
        cleanups.push(
          watchErrors((kind) => {
            void analytics.track('runtime_error', { kind })
          }),
        )
      mounted = true
    } catch (error) {
      destroy()
      throw error
    }
  }
  return {
    init,
    destroy,
    storage,
    i18n,
    analytics,
    events,
    get privacy() {
      return privacy
    },
    audio,
    install: { prompt: () => install?.install() },
    feedback: { open: (source?: string, running?: boolean) => feedback?.open(source, running) },
    support: link(support),
    catalog: link(catalog),
  }
}
export type Game = ReturnType<typeof createGame>
