/* Moj Novčanik – rad bez interneta + obaveštenja */
const CACHE='mojnovcanik-v7-10';
const FILES=['./','index.html','manifest.webmanifest','icon-192.png','icon-512.png','icon-maskable-512.png','apple-touch-icon.png','favicon.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==CACHE&&x!=='mn-data').map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  const r=e.request;if(r.method!=='GET'||new URL(r.url).origin!==location.origin)return;
  e.respondWith(fetch(r).then(res=>{const cp=res.clone();caches.open(CACHE).then(c=>c.put(r,cp));return res}).catch(()=>caches.match(r).then(m=>m||caches.match('index.html'))));
});
/* klik na obaveštenje otvara aplikaciju */
self.addEventListener('notificationclick',e=>{e.notification.close();const u=(e.notification.data&&e.notification.data.url)||'./';
  e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(cs=>{for(const c of cs){if('focus' in c)return c.focus()}return self.clients.openWindow(u)}))});
/* povremena provera u pozadini (Android, instalirana aplikacija) */
const pad=n=>String(n).padStart(2,'0');
const isoNow=()=>{const d=new Date();return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())};
const daysTo=ds=>{const[y,m,d]=ds.split('-').map(Number);const n=new Date();n.setHours(0,0,0,0);return Math.round((new Date(y,m-1,d)-n)/864e5)};
const fill=(s,o)=>{for(const k in o)s=s.replace('{'+k+'}',o[k]);return s};
async function bgCheck(){const c=await caches.open('mn-data');const r=await c.match('snap.json');if(!r)return;const S=await r.json();if(!S.on||S.push)return;
  const sr=await c.match('sent.json');const sent=sr?await sr.json():{};const td=isoNow(),mk=td.slice(0,7);let ch=false;const T=S.tx;
  for(const b of S.books){for(const it of b.items){const dd=daysTo(it.d);if(dd>S.days)continue;const key='d|'+it.id+'|'+it.d+'|'+(dd<0?'late':'due');if(sent[key])continue;
      await self.registration.showNotification(fill(T.dueT,{n:it.nm}),{body:it.vT+' · '+(dd<0?fill(T.late,{n:-dd}):dd===0?T.today:dd===1&&T.tom?T.tom:fill(T.inn,{n:dd}))+' ('+it.dT+')',tag:key,icon:'icon-192.png',badge:'favicon.png',data:{url:'./'}});sent[key]=td;ch=true}
    if(S.low>0&&b.month===mk&&b.act&&b.bal<S.low){const key='l|'+b.id+'|'+mk;if(!sent[key]){await self.registration.showNotification(fill(T.lowT,{v:S.lowT}),{body:fill(fill(T.lowB,{b:b.name}),{v:b.balT}),tag:key,icon:'icon-192.png',badge:'favicon.png',data:{url:'./'}});sent[key]=td;ch=true}}}
  if(ch)await c.put('sent.json',new Response(JSON.stringify(sent),{headers:{'Content-Type':'application/json'}}))}
self.addEventListener('periodicsync',e=>{if(e.tag==='mn-check')e.waitUntil(bgCheck())});
/* push sa servera */
self.addEventListener('push',e=>{let d={};try{d=e.data?e.data.json():{}}catch(x){d={title:'Moj Novčanik',body:e.data?e.data.text():''}}
  e.waitUntil(self.registration.showNotification(d.title||'Moj Novčanik',{body:d.body||'',tag:d.tag||'mn',icon:'icon-192.png',badge:'favicon.png',data:{url:'./'}}))});
