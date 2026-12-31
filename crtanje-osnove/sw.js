/* Crtanje osnove – rad bez interneta */
const CACHE='osnova-v17',FILES=['./','index.html','manifest.webmanifest','ikona3-192.png','ikona3-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('osnova-')&&x!==CACHE).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const r=e.request;if(r.method!=='GET'||new URL(r.url).origin!==location.origin)return;
  /* slab signal na terenu: posle 2,5 s bez odgovora otvara se sačuvana verzija, a nova se preuzima u pozadini */
  const net=fetch(r).then(s=>{if(s.ok){const c=s.clone();caches.open(CACHE).then(k=>k.put(r,c))}return s}),old=()=>caches.match(r).then(m=>m||(r.mode==='navigate'?caches.match('index.html'):undefined));
  e.waitUntil(net.catch(()=>{}));
  e.respondWith(new Promise((ok,no)=>{const t=setTimeout(()=>old().then(m=>m&&ok(m)),2500);net.then(s=>{clearTimeout(t);ok(s)},x=>{clearTimeout(t);old().then(m=>m?ok(m):no(x))})}))});
