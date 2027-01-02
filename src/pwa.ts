import { installOptions, localPath, color, gameName, type InstallOptions } from './options.js'
import type { OfflineOptions } from './offline.js'
export interface PwaOptions extends InstallOptions {
  icon512: string
  maskable?: string
  shortName?: string
  theme?: string
  background?: string
  start?: string
  cacheName?: string
  offline?: OfflineOptions
}
export function manifest(o: PwaOptions) {
  const { name, icon, panel } = installOptions(o)
  const start = localPath(o.start ?? '/')
  const entry = (src: string, size: number, purpose = 'any') => ({
    src: localPath(src),
    type: 'image/png',
    sizes: size + 'x' + size,
    purpose,
  })
  return {
    id: start,
    name,
    short_name: o.shortName === undefined ? name : gameName(o.shortName),
    display: 'standalone',
    start_url: start,
    scope: start.endsWith('/') ? start : start.slice(0, start.lastIndexOf('/') + 1),
    theme_color: color(o.theme ?? panel),
    background_color: color(o.background ?? o.theme ?? panel),
    categories: ['games'],
    icons: [
      entry(icon, 192),
      entry(o.icon512, 512),
      ...(o.maskable ? [entry(o.maskable, 512, 'maskable')] : []),
    ],
  }
}

function escapeText(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

/** Launch fallback by default. Opt in only with a public, post-build offline manifest. */
export function serviceWorker(o: PwaOptions) {
  const { name, icon, panel, accent } = installOptions(o)
  const start = localPath(o.start ?? '/')
  if (o.offline?.enabled === true) {
    if (start !== '/' || (o.worker && o.worker !== '/game-sw.js'))
      throw Error('Offline games require root scope')
    return "importScripts('/offline-sw.js')\n"
  }
  const cacheName = o.cacheName ?? 'launch-' + start + '-v1'
  if (typeof cacheName !== 'string' || !cacheName.trim()) throw new Error('Expected a cache name')
  const offline = `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeText(name)}</title><body style="margin:0;display:grid;place-items:center;background:${panel};color:white;min-height:100vh;text-align:center;font:16px system-ui">
<main><img src="${icon}" width="96" height="96" alt="" style="border-radius:24px">
<h1>${escapeText(name)}</h1><p>Reconnect to load the game.</p>
<a style="display:inline-block;background:${accent};color:#101923;padding:12px 24px;border-radius:12px;text-decoration:none" href="">Try again</a></main></body></html>`
  return `const {cacheName,icon,start,offline} = ${JSON.stringify({ cacheName, icon, start, offline })}
self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.add(new Request(icon, {credentials:'omit',redirect:'error'}))).catch(() => {}))
})
self.addEventListener('fetch', event => {
  const request = event.request
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin) return
  if (url.pathname === icon && !url.search) {
    event.respondWith(fetch(request).catch(async () => (await (await caches.open(cacheName)).match(icon)) || Response.error()))
  } else if (request.mode === 'navigate' && url.pathname === start) {
    event.respondWith(fetch(request).catch(() => new Response(offline, {headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}})))
  }
})
`
}
