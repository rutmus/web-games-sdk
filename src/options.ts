export interface InstallOptions {
  name: string
  icon: string
  accent?: string
  panel?: string
  /** Register only when a local path is explicitly supplied. */
  worker?: string
  /** Also accept one-shot #install links on fragment-safe routes. */
  installHash?: boolean
}
export function localPath(path: string) {
  if (
    typeof path !== 'string' ||
    !/^\/(?!\/)[\w./-]*$/.test(path) ||
    path.split('/').some((s) => s === '..' || s === '.')
  )
    throw new TypeError('Expected an absolute same-origin path')
  return path
}
export function color(value: string) {
  if (typeof value !== 'string' || !/^#[\da-f]{6}$/i.test(value))
    throw new TypeError('Expected a six-digit hex color')
  return value
}
export function gameName(value: string) {
  if (typeof value !== 'string' || !value.trim() || value.length > 100)
    throw new TypeError('Expected a short app name')
  return value.trim()
}
export function installOptions(options: InstallOptions) {
  const name = gameName(options.name)
  return {
    name,
    ...(options.installHash === true ? { installHash: true } : {}),
    icon: localPath(options.icon),
    accent: color(options.accent ?? '#ffd670'),
    panel: color(options.panel ?? '#192437'),
    worker: options.worker === undefined ? undefined : localPath(options.worker),
  }
}
