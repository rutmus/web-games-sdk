const {cacheName,icon,start,offline} = {"cacheName":"launch-/web-games-sdk/vanilla/-v1","icon":"/web-games-sdk/vanilla/star-192.png","start":"/web-games-sdk/vanilla/","offline":"<!doctype html>\n<html lang=\"en\"><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">\n<title>Starlight · Vanilla JS</title><body style=\"margin:0;display:grid;place-items:center;background:#142844;color:white;min-height:100vh;text-align:center;font:16px system-ui\">\n<main><img src=\"/web-games-sdk/vanilla/star-192.png\" width=\"96\" height=\"96\" alt=\"\" style=\"border-radius:24px\">\n<h1>Starlight · Vanilla JS</h1><p>Reconnect to load the game.</p>\n<a style=\"display:inline-block;background:#f5d971;color:#101923;padding:12px 24px;border-radius:12px;text-decoration:none\" href=\"\">Try again</a></main></body></html>"}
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
