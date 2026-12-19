// Test: servisni radnik prima push poruku i prikazuje obaveštenje (kao kad je aplikacija zatvorena).
const { chromium } = require('playwright');
const R = []; const ok = (t, u, d = '') => { R.push({ t, r: u ? 'PASS' : 'FAIL' }); console.log((u ? 'PASS ' : 'FAIL ') + t + (d ? ' · ' + d : '')) };
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext(); await ctx.grantPermissions(['notifications'], { origin: 'http://localhost:8090' });
  const p = await ctx.newPage(); const err = []; p.on('pageerror', e => err.push(e.message));
  try {
    await p.goto('http://localhost:8090/manifest.webmanifest');
    const regId = await p.evaluate(async () => { const r = await navigator.serviceWorker.register('/sw.js'); await navigator.serviceWorker.ready; return r.scope });
    ok('Servisni radnik se registruje', !!regId, regId);
    const cdp = await ctx.newCDPSession(p); await cdp.send('ServiceWorker.enable');
    const reg = await new Promise(res => { cdp.on('ServiceWorker.workerRegistrationUpdated', e => { const x = e.registrations.find(r => r.scopeURL.startsWith('http://localhost:8090')); if (x) res(x) }) });
    const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
    await sw.evaluate(() => { self.__n = []; const o = self.registration.showNotification.bind(self.registration); self.registration.showNotification = (t, op) => { self.__n.push({ t, b: op.body, tag: op.tag }); return o(t, op).catch(() => { }) } });
    // stranica nije u fokusu → obaveštenje mora da se prikaže
    await p.goto('about:blank');
    await cdp.send('ServiceWorker.deliverPushMessage', { origin: 'http://localhost:8090', registrationId: reg.registrationId, data: JSON.stringify({ title: 'Nova rezervacija R-0002', body: 'Marko M. · 028 · 02.01.–05.01. · uneo/la: Danka J.', tag: 'rez-test' }) });
    await p.waitForTimeout(1500);
    const n = await sw.evaluate(() => self.__n);
    ok('Push poruka prikazuje obaveštenje sa naslovom i tekstom', n.some(x => x.t === 'Nova rezervacija R-0002' && /Danka/.test(x.b) && x.tag === 'rez-test'), JSON.stringify(n));
    ok('Nema grešaka', !err.length, err.join(' | '));
  } catch (e) { console.log('TEST PAO', e.message); ok('Test bez pada', false, e.message) }
  await b.close(); const f = R.filter(x => x.r === 'FAIL').length; console.log(`UKUPNO: ${R.length - f} PASS, ${f} FAIL`); process.exit(f ? 1 : 0);
})();
