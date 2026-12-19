// Test: dva administratora iste agencije (Saša i Danka) – vidljivost rezervacija, dugme Nova rezervacija,
// obaveštenje sa zvukom kad drugi unese rezervaciju, pregled novih rezervacija pri ulasku.
const { chromium } = require('playwright');
const fs = require('fs');
const OUT = process.env.RP7_OUT || require('path').join(__dirname, 'snimci') + '/'; fs.mkdirSync(OUT, { recursive: true });
const FAKE = fs.readFileSync(__dirname + '/fake-supabase.js', 'utf8');
const URL = 'http://localhost:8090/';
const R = []; const ok = (t, u, d = '') => { R.push({ t, r: u ? 'PASS' : 'FAIL', d }); console.log((u ? 'PASS ' : 'FAIL ') + t + (d ? ' · ' + d : '')) };
const cekaj = (p, fn, arg, ms = 10000) => p.waitForFunction(fn, arg, { timeout: ms }).then(() => true).catch(() => false);
async function stran(ctx) { const p = await ctx.newPage(); await p.setViewportSize({ width: 1366, height: 820 }); p._err = []; p.on('pageerror', e => p._err.push(e.message)); return p }
async function uApp(p) { await p.waitForFunction(() => window.Cloud && Cloud._stanje().faza === 'app', null, { timeout: 20000 }); await p.waitForTimeout(600) }
async function spijun(p) { await p.evaluate(() => { window.__zv = 0; Cloud.zvuk = () => { window.__zv++ }; window.__sis = 0; if (window.ServiceWorkerRegistration) ServiceWorkerRegistration.prototype.showNotification = function () { window.__sis++; return Promise.resolve() }; const N = window.Notification; window.Notification = function () { window.__sis++ }; window.Notification.permission = 'granted'; window.Notification.requestPermission = () => Promise.resolve('granted') }) }
async function prijava(p, m) { await p.goto(URL); await p.click('#uvod-kreni'); await p.waitForSelector('#lg_m'); await p.fill('#lg_m', m); await p.fill('#lg_p', 'lozinka123'); await p.click('button[type=submit]'); await uApp(p) }
async function rez(p, ime, od, do_) {
  await p.evaluate(() => go('rezervacije')); await p.click('button:has-text("Nova rezervacija")'); await p.waitForSelector('#b_apt');
  await p.fill('#b_from', od); await p.fill('#b_to', do_); await p.fill('#b_name', ime); if (await p.$('#b_price')) await p.fill('#b_price', '200');
  await p.click('#mok'); await p.waitForTimeout(400); await p.waitForFunction(() => Cloud._stanje().pend === 0, null, { timeout: 10000 });
}
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext(); await ctx.addInitScript(FAKE);
  try {
    const A = await stran(ctx);
    await A.goto(URL); await A.click('#uvod-kreni'); await A.waitForSelector('.lg-card');
    await A.click('.lg-tabs >> text=Nova agencija'); await A.fill('#lg_a', 'Zlatibor Property'); await A.fill('#lg_i', 'Saša J.'); await A.fill('#lg_m', 'sasa@zpm.rs'); await A.fill('#lg_p', 'lozinka123'); await A.fill('#lg_p2', 'lozinka123'); await A.click('button:has-text("Registruj se")'); await uApp(A);
    await A.evaluate(() => { const S = __rp7.S; S.owners.push({ id: 'o1', name: 'Petar Petrović', email: 'p@p.rs', phone: '', active: true }); S.apts.push({ id: 'a1', code: '101', building: 'Vila Test', m2: 38, ownerId: 'o1', cap: 4, color: '#1f7a5e' }); S.contracts.push({ id: 'k1', aptId: 'a1', ver: 1, from: '2026-01-01', pk: 'full', pct: 35, base: 'bruto', minFee: 0, clean: 3000, kombinovano: true }); save() });
    await A.waitForFunction(() => Cloud._stanje().pend === 0, null, { timeout: 10000 });
    await A.evaluate(() => Cloud.napraviNalog('danka@zpm.rs', 'Danka J.', 'admin', null, 'lozinka123')); await A.waitForTimeout(600); await A.evaluate(() => closeM());
    await spijun(A);
    const B = await stran(ctx); await prijava(B, 'danka@zpm.rs'); await spijun(B);
    ok('Danka je u istoj agenciji i vidi apartman', await B.evaluate(() => __rp7.S.apts.length === 1 && __rp7.S.apts[0].code === '101'));
    await B.evaluate(() => go('rezervacije')); await B.click('button:has-text("Nova rezervacija")');
    ok('Kod Danke radi dugme „Nova rezervacija" (otvara unos)', await cekaj(B, () => !!document.getElementById('b_apt'))); await B.evaluate(() => closeM());
    const od = await A.evaluate(() => addD(todayISO(), 14)), do_ = await A.evaluate(() => addD(todayISO(), 17));
    await rez(A, 'Marko M.', od, do_);
    ok('Rezervacija koju je uneo Saša stigla je Danki uživo', await cekaj(B, () => __rp7.S.bookings.some(x => x.guestName === 'Marko M.')));
    const t = await B.evaluate(() => document.getElementById('toast').innerText);
    ok('Danka dobija obaveštenje „Nova rezervacija" sa imenom ko je uneo', /Nova rezervacija/.test(t) && /Saša/.test(t), t.replace(/\n/g, ' | ').slice(0, 120));
    ok('Danki se pustio zvuk i sistemsko obaveštenje', await B.evaluate(() => window.__zv === 1 && window.__sis >= 1), JSON.stringify(await B.evaluate(() => [window.__zv, window.__sis])));
    await B.screenshot({ path: OUT + 'A0-obavestenje.png' });
    ok('Saša ne dobija obaveštenje za svoju rezervaciju', await A.evaluate(() => window.__zv === 0));
    const z = await A.evaluate(() => { const x = __rp7.S.bookings.find(b => b.guestName === 'Marko M.'); return { by: x.cBy, at: !!x.cAt } });
    ok('Rezervacija pamti ko ju je uneo i kada', z.by === 'Saša J.' && z.at, JSON.stringify(z));
    // obrnuto: Danka unosi, Saša čuje
    await rez(B, 'Ana K.', addD0(od, 5), addD0(od, 8));
    ok('Rezervacija koju je unela Danka stigla je Saši sa zvukom', await cekaj(A, () => __rp7.S.bookings.some(x => x.guestName === 'Ana K.') && window.__zv === 1));
    // pregled pri ulasku
    await B.evaluate(() => Cloud.logout()); await B.waitForTimeout(800);
    await rez(A, 'Ivan B.', addD0(od, 10), addD0(od, 12));
    await prijava(B, 'danka@zpm.rs');
    ok('Pri ulasku Danka vidi spisak novih rezervacija od poslednjeg ulaska', await cekaj(B, () => /Nove rezervacije \(1\)/.test(document.getElementById('modal').innerText) && /Ivan B\./.test(document.getElementById('modal').innerText)));
    await B.screenshot({ path: OUT + 'A1-nove-pri-ulasku.png' });
    await B.click('.nrz'); ok('Klik na stavku otvara rezervaciju', await cekaj(B, () => /R-\d{4}/.test(document.querySelector('#modal h2')?.innerText || '')));
    await B.evaluate(() => closeM()); await B.evaluate(() => go('podesavanja')); await B.waitForTimeout(300);
    ok('Podešavanja: kartica obaveštenja (zvuk, uključivanje, proba)', await B.evaluate(() => /Obaveštenja o rezervacijama/.test(document.body.innerText) && !!document.querySelector('button[onclick*="probaObavestenja"]')));
    await B.screenshot({ path: OUT + 'A2-podesavanja-obavestenja.png', fullPage: false });
    ok('Nema grešaka u kodu', !A._err.length && !B._err.length, [...A._err, ...B._err].join(' | '));
  } catch (e) { console.log('TEST PAO', e.message); ok('Test završen bez pada', false, e.message) }
  await b.close();
  const f = R.filter(x => x.r === 'FAIL').length; console.log(`UKUPNO: ${R.length - f} PASS, ${f} FAIL`); process.exit(f ? 1 : 0);
})();
function addD0(d, n) { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10) }
