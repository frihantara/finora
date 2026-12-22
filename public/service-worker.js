/**
 * FINORA - pembersih service worker versi PWA lama.
 * File ini sengaja dibiarkan ada: browser yang masih menyimpan
 * service worker lama akan mengunduh file ini, menghapus semua cache
 * FINORA, melepas dirinya sendiri, lalu memuat ulang halaman.
 * Tidak ada yang di-cache lagi.
 */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.map((k) => caches.delete(k)));
    await self.registration.unregister();
    const wins = await self.clients.matchAll({ type: 'window' });
    wins.forEach((w) => w.navigate(w.url));
  })());
});
