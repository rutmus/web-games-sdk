/** A public invitation must never contain seat credentials or other query parameters. */
export function inviteLink(base: string, code: string, parameter: 'join' | 'room' = 'room') {
  const url = new URL(base)
  if (url.protocol !== 'https:' && url.protocol !== 'http:')
    throw new TypeError('Expected a web address')
  return url.origin + url.pathname + '?' + parameter + '=' + encodeURIComponent(code)
}
export function roomCode(input: string, limit = 6) {
  return input
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, limit)
}
export function invitation(search: string, limit = 6) {
  const q = new URLSearchParams(search)
  const code = (q.get('join') || q.get('room') || '').trim().toUpperCase()
  return code.length <= limit && /^[A-Z0-9]+$/.test(code) ? code : ''
}
export async function shareInvite(
  options: {
    code: string
    url: string
    title: string
    text?: string
    via?: 'code' | 'link' | 'share'
  },
  target: Pick<Navigator, 'share' | 'clipboard'> = navigator,
): Promise<'shared' | 'copied' | 'cancelled' | 'manual'> {
  const { via = 'share', title, url, text, code } = options
  if (via === 'share' && typeof target.share === 'function') {
    try {
      await target.share({ title, url, ...(text ? { text } : {}) })
      return 'shared'
    } catch (error) {
      if ((error as Error)?.name === 'AbortError') return 'cancelled'
    }
  }
  try {
    await target.clipboard.writeText(via === 'code' ? code : url)
    return 'copied'
  } catch {
    return 'manual'
  }
}
