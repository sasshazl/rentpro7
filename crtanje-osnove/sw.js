/* Crtanje osnove – rad bez interneta */
const CACHE='osnova-v14',FILES=['./','index.html','manifest.webmanifest','ikona3-192.png','ikona3-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('osnova-')&&x!==CACHE).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const r=e.request;if(r.method!=='GET'||new URL(r.url).origin!==location.origin)return;
  e.respondWith(fetch(r).then(s=>{if(s.ok){const c=s.clone();caches.open(CACHE).then(k=>k.put(r,c))}return s}).catch(()=>caches.match(r).then(m=>m||caches.match('index.html'))))});
