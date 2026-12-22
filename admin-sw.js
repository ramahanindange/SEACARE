// SEACARE Admin app: lets the admin page be installed on a phone.
// It always loads fresh data from the internet (nothing private is stored on the phone).
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).catch(() => new Response(
      '<meta name="viewport" content="width=device-width,initial-scale=1"><body style="font:18px sans-serif;padding:40px;text-align:center;color:#0b2545">' +
      '<h2>No internet</h2><p>SEACARE Admin needs an internet connection. Please connect and try again.</p></body>',
      { headers: { 'Content-Type': 'text/html' } })));
  }
});
