// Minimal network-first Service Worker enabling native Desktop & Android PWA installation
self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
  // Always fetch fresh from network so updates & AI API calls never serve stale cache
  if (event.request.method !== "GET") return;
  event.respondWith(fetch(event.request));
});
