// Service worker minimal : sert uniquement à rendre l'app installable sur
// l'écran d'accueil. Les données d'horaires ne sont jamais mises en cache
// ici (elles doivent toujours venir du réseau) — le cache "dernière valeur
// connue" est géré côté app via localStorage.
self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
  // Laisse passer toutes les requêtes directement au réseau.
  event.respondWith(fetch(event.request));
});
