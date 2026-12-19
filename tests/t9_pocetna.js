// Test: početna strana (talasi, dva dugmeta) i prijava vlasnika.
const { chromium } = require('playwright');
const fs = require('fs');
const OUT = process.env.RP7_OUT || require('path').join(__dirname, 'snimci') + '/'; fs.mkdirSync(OUT, { recursive: true });
const FAKE = fs.readFileSync(__dirname + '/fake-supabase.js', 'utf8');
const R = []; const ok = (t, u, d = '') => { R.push({ t, r: u ? 'PASS' : 'FAIL' }); console.log((u ? 'PASS ' : 'FAIL ') + t + (d ? ' · ' + d : '')) };
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext(); await ctx.addInitScript(FAKE);
  const err = []; const A = await ctx.newPage(); A.on('pageerror', e => err.push(e.message)); await A.setViewportSize({ width: 1366, height: 820 });
  try {
    await A.goto('http://localhost:8090/'); await A.waitForSelector('#uvod-vlasnik'); await A.waitForTimeout(1600);
    ok('Početna: dva dugmeta (agencija i vlasnik)', await A.evaluate(() => /Prijava agencije/.test(document.body.innerText) && /Prijava vlasnika/.test(document.body.innerText)));
    ok('Početna: linije se crtaju i pomeraju', await A.evaluate(async () => { const c = document.getElementById('uvod-c'), g = c.getContext('2d'); const d1 = c.toDataURL(); await new Promise(r => setTimeout(r, 400)); return d1.length > 20000 && d1 !== c.toDataURL() }));
    await A.screenshot({ path: OUT + 'C0-pocetna.png' });
    // agencija + vlasnik
    await A.click('#uvod-kreni'); await A.waitForSelector('.lg-card');
    ok('Prijava agencije: kartice Prijava / Nova agencija', await A.evaluate(() => !!document.querySelector('.lg-tabs')));
    await A.click('.lg-tabs >> text=Nova agencija'); await A.fill('#lg_a', 'ZPM'); await A.fill('#lg_i', 'Saša J.'); await A.fill('#lg_m', 's@zpm.rs'); await A.fill('#lg_p', 'lozinka123'); await A.fill('#lg_p2', 'lozinka123'); await A.click('button:has-text("Registruj se")');
    await A.waitForFunction(() => window.Cloud && Cloud._stanje().faza === 'app', null, { timeout: 20000 });
    await A.evaluate(() => { const S = __rp7.S; S.owners.push({ id: 'o1', name: 'Petar Petrović', email: 'p@p.rs', phone: '', active: true }); S.apts.push({ id: 'a1', code: '028', building: 'Binis', m2: 38, ownerId: 'o1', cap: 4, color: '#1f7a5e' }); S.contracts.push({ id: 'k1', aptId: 'a1', ver: 1, from: '2026-01-01', pk: 'full', pct: 35, base: 'bruto', minFee: 0, clean: 3000, kombinovano: true }); save() });
    await A.waitForFunction(() => Cloud._stanje().pend === 0, null, { timeout: 10000 });
    await A.evaluate(() => Cloud.nalogVlasnika('o1', 'lozinka123')); await A.waitForTimeout(600);
    const V = await ctx.newPage(); V.on('pageerror', e => err.push(e.message)); await V.setViewportSize({ width: 412, height: 880 });
    await V.goto('http://localhost:8090/'); await V.waitForSelector('#uvod-vlasnik'); await V.waitForTimeout(1500); await V.screenshot({ path: OUT + 'C1-pocetna-telefon.png' });
    await V.click('#uvod-vlasnik'); await V.waitForSelector('#lg_m');
    ok('Prijava vlasnika: poseban ekran bez „Nova agencija"', await V.evaluate(() => /Prijava vlasnika/.test(document.querySelector('.lg-card').innerText) && !document.querySelector('.lg-tabs')));
    await V.screenshot({ path: OUT + 'C2-prijava-vlasnika.png' });
    await V.fill('#lg_m', 'p@p.rs'); await V.fill('#lg_p', 'lozinka123'); await V.click('button[type=submit]');
    await V.waitForFunction(() => Cloud._stanje().faza === 'app', null, { timeout: 20000 }); await V.waitForTimeout(600);
    ok('Vlasnik ulazi u svoj apartman', await V.evaluate(() => U.role === 'owner' && __rp7.S.apts.length === 1 && /028/.test(document.body.innerText)));
    await V.evaluate(() => Cloud.logout()); await V.waitForTimeout(500);
    await V.click('.lg-pocetna'); await V.waitForTimeout(300);
    ok('„← Početna" vraća na početnu stranu', await V.evaluate(() => !!document.getElementById('uvod-vlasnik')));
    ok('Nema grešaka', !err.length, err.join(' | '));
  } catch (e) { console.log('TEST PAO', e.message); ok('Test bez pada', false, e.message) }
  await b.close(); const f = R.filter(x => x.r === 'FAIL').length; console.log(`UKUPNO: ${R.length - f} PASS, ${f} FAIL`); process.exit(f ? 1 : 0);
})();
