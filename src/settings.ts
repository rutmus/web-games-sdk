import type { StorageBackend } from './services.js'

export interface ToggleOptions {
  fallback: boolean
  on?: string
  off?: string
}

/** Keep existing persisted encodings, including inverted flags such as muted. */
export function createToggle(storage: StorageBackend, key: string, options: ToggleOptions) {
  const { on = 'true', off = 'false', fallback } = options
  if (!key || on === off || typeof on !== 'string' || typeof off !== 'string')
    throw new TypeError('Invalid toggle')
  function get() {
    try {
      const value = storage.getItem(key)
      return value === on ? true : value === off ? false : fallback
    } catch {
      return fallback
    }
  }
  function set(value: boolean) {
    if (typeof value !== 'boolean') return false
    try {
      const prior = storage.getItem(key)
      if (prior !== null && prior !== on && prior !== off) return false
      storage.setItem(key, value ? on : off)
      return true
    } catch {
      return false
    }
  }
  return { get, set }
}

export function settingSwitch(label: string, checked: boolean) {
  return { role: 'switch' as const, 'aria-label': label, 'aria-checked': !!checked }
}
export function syncSettingSwitch(element: HTMLElement, label: string, checked: boolean) {
  for (const [key, value] of Object.entries(settingSwitch(label, checked)))
    element.setAttribute(key, String(value))
}

export type SettingsItem = { label: string } & (
  | { get: () => boolean; set: (value: boolean) => boolean | void }
  | { action: () => void }
)
export interface SettingsOptions {
  title: string
  items: readonly SettingsItem[]
  closeLabel?: string
  errorLabel?: string
  parent?: HTMLElement
}

/** A native modal, styled by the game. Labels are text, never markup. */
export function mountSettings(options: SettingsOptions) {
  const parent = options.parent ?? document.body
  const doc = parent.ownerDocument
  const dialog = doc.createElement('dialog')
  dialog.setAttribute('data-game-settings', '')
  dialog.setAttribute('aria-label', options.title)
  const title = doc.createElement('h2')
  title.textContent = options.title
  const status = doc.createElement('p')
  status.setAttribute('role', 'status')
  dialog.append(title)
  const refreshers: (() => void)[] = []
  const button = (label: string) => {
    const node = doc.createElement('button')
    node.type = 'button'
    node.textContent = label
    dialog.append(node)
    return node
  }
  const refresh = () => refreshers.forEach((update) => update())
  let dead = false
  for (const item of options.items) {
    const node = button(item.label)
    if ('action' in item) {
      node.onclick = () => {
        dialog.close()
        item.action()
      }
    } else {
      refreshers.push(() => syncSettingSwitch(node, item.label, item.get()))
      node.onclick = () => {
        status.textContent = ''
        try {
          if (item.set(!item.get()) === false) throw Error()
        } catch {
          status.textContent = options.errorLabel ?? 'Could not save this setting.'
        }
        refresh()
      }
    }
  }
  dialog.append(status)
  button(options.closeLabel ?? 'Close').onclick = () => dialog.close()
  parent.append(dialog)
  return {
    dialog,
    refresh,
    open() {
      if (dead || dialog.open) return
      status.textContent = ''
      refresh()
      dialog.showModal()
    },
    close() {
      if (dialog.open) dialog.close()
    },
    destroy() {
      dead = true
      if (dialog.open) dialog.close()
      for (const node of dialog.querySelectorAll('button')) node.onclick = null
      dialog.remove()
    },
  }
}

/** Mount an existing game's dialog in an effect. Return an idempotent cleanup. */
export function openSettingsPanel(
  dialog: HTMLDialogElement,
  options: {
    opener?: HTMLElement | null
    lockScroll?: boolean
    focus?: string
  } = {},
) {
  const body = dialog.ownerDocument.body
  const before = body.style.overflow
  const input = options.focus ? dialog.querySelector<HTMLElement>(options.focus) : null
  dialog.showModal()
  if (options.lockScroll) body.style.overflow = 'hidden'
  input?.focus()
  let active = true
  function cleanup() {
    if (!active) return
    active = false
    dialog.removeEventListener('close', onClose)
    if (dialog.open) dialog.close()
    if (options.lockScroll) body.style.overflow = before
    if (options.opener?.isConnected) options.opener.focus({ preventScroll: true })
  }
  function onClose() {
    if (!dialog.open) cleanup()
  }
  dialog.addEventListener('close', onClose)
  return cleanup
}
