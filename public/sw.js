/* RENT PRO 7 CLOUD – service worker: aplikacija se otvara i bez interneta.
   Podaci se NE keširaju ovde (njih čuva cloud.js); keširaju se samo fajlovi aplikacije. */
const KES = 'rp7-app-1.0.16';
const FAJLOVI = ['./', 'index.html', 'app.js', 'cloud.js', 'vendor/supabase.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(KES).then(c => c.addAll(FAJLOVI)).then(() => self.skipWaiting())) });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== KES).map(x => caches.delete(x)))).then(() => self.clients.claim())) });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;   // baza, prijava i slike idu direktno na server
  // mreža prvo (uvek najnovija verzija), keš kad nema interneta
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(KES).then(k => k.put(e.request, c)) } return r })
    .catch(() => caches.match(e.request).then(r => r || caches.match('index.html'))));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(l => { const w = l.find(c => 'focus' in c); return w ? w.focus() : self.clients.openWindow('./') }));
});

// push obaveštenje sa servera (stiže i kad je aplikacija zatvorena)
self.addEventListener('push', e => {
  let d = {}; try { d = e.data ? e.data.json() : {} } catch (x) { d = { body: e.data ? e.data.text() : '' } }
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(l => {
    if (l.some(c => c.visibilityState === 'visible' && c.focused)) return;   // aplikacija je otvorena – javlja se sama, sa zvukom
    return self.registration.showNotification(d.title || 'RENT PRO 7', { body: d.body || '', tag: d.tag || 'rp7', renotify: true, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', vibrate: [120, 60, 120], data: { url: d.url || './' } });
  }));
});
