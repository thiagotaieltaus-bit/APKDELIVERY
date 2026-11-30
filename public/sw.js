// Service worker mínimo: permite instalar la tienda como app. Siempre va a la red primero.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});
