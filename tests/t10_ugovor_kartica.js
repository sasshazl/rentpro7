// Test: kartica apartmana (veći naziv objekta, klik na Paket = izmena, kombinovani management, zakazana promena).
const { chromium } = require('playwright');
const fs = require('fs');
const OUT = process.env.RP7_OUT || require('path').join(__dirname, 'snimci') + '/'; fs.mkdirSync(OUT, { recursive: true });
const FAKE = fs.readFileSync(__dirname + '/fake-supabase.js', 'utf8');
const R = []; const ok = (t, u, d = '') => { R.push({ t, r: u ? 'PASS' : 'FAIL' }); console.log((u ? 'PASS ' : 'FAIL ') + t + (d ? ' · ' + d : '')) };
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 412, height: 900 } }); await ctx.addInitScript(FAKE);
  const p = await ctx.newPage(); const err = []; p.on('pageerror', e => err.push(e.message));
  try {
    await p.goto('http://localhost:8090/'); await p.click('#uvod-kreni'); await p.waitForSelector('.lg-card');
    await p.click('.lg-tabs >> text=Nova agencija'); await p.fill('#lg_a', 'ZPM'); await p.fill('#lg_i', 'Saša J.'); await p.fill('#lg_m', 's@zpm.rs'); await p.fill('#lg_p', 'lozinka123'); await p.fill('#lg_p2', 'lozinka123'); await p.click('button:has-text("Registruj se")');
    await p.waitForFunction(() => window.Cloud && Cloud._stanje().faza === 'app', null, { timeout: 20000 }); await p.waitForTimeout(2800); await p.evaluate(() => closeM());
    await p.evaluate(() => { __rp7.S.owners.push({ id: 'o1', name: 'Slobodan Spasojević', email: 's@s.rs', phone: '', active: true }); save(); go('apartmani') });
    await p.click('button:has-text("Novi apartman")'); await p.waitForSelector('#na_c');
    ok('Novi apartman: izbor načina saradnje (kombinovani / samo agencija)', await p.evaluate(() => /Kombinovani management/.test(document.getElementById('modal').innerText) && /Samo agencija/.test(document.getElementById('modal').innerText)));
    await p.fill('#na_c', '028'); await p.fill('#na_b', 'Binis'); await p.fill('#na_m', '38'); await p.fill('#na_k', '4'); await p.fill('#na_pct', '35');
    await p.screenshot({ path: OUT + 'D0-novi-apartman.png' }); await p.click('#mok'); await p.waitForTimeout(400);
    ok('Novi apartman sačuvan kao kombinovani', await p.evaluate(() => __rp7.S.contracts.some(c => c.kombinovano === true && c.pct === 35)));
    await p.evaluate(() => { closeM(); go('apartmani') }); await p.waitForTimeout(300);
    ok('Kartica: naziv objekta je veći', await p.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.abld')).fontSize) >= 18));
    ok('Kartica: piše „Kombinovani management"', await p.evaluate(() => /Kombinovani management/i.test(document.querySelector('.acard').innerText)));
    // zakazana promena od sledećeg meseca
    await p.click('.apk'); await p.waitForSelector('#k_pct');
    ok('Klik na polje Paket otvara izmenu ugovora', true);
    await p.fill('#k_pct', '30'); await p.click('button:has-text("Od 1. sledećeg")'); await p.click('#mok'); await p.waitForTimeout(300); await p.evaluate(() => go('apartmani'));
    const t1 = await p.evaluate(() => document.querySelector('.apk').innerText);
    ok('Kartica pokazuje i zakazanu promenu (od 01.01.: Full 30%)', /Full 35%/i.test(t1) && /od 01\.01\.: Full 30%/i.test(t1), t1.replace(/\n/g, ' | '));
    await p.screenshot({ path: OUT + 'D1-kartica-zakazano.png' });
    // promena od ovog meseca, samo agencija
    await p.click('.apk'); await p.waitForSelector('#k_pct');
    ok('U izmeni se vidi upozorenje o zakazanoj promeni', await p.evaluate(() => /Već postoji zakazana promena/.test(document.getElementById('modal').innerText)));
    await p.fill('#k_pct', '30'); await p.click('button:has-text("Od 1. ovog meseca")'); await p.click('.kmi button:has-text("Samo agencija")'); await p.screenshot({ path: OUT + 'D2-izmena-ugovora.png' }); await p.click('#mok'); await p.waitForTimeout(300); await p.evaluate(() => go('apartmani'));
    const t2 = await p.evaluate(() => document.querySelector('.apk').innerText);
    ok('Od ovog meseca: Full 30% · Samo agencija', /Full 30%/i.test(t2) && /Samo agencija/i.test(t2) && !/od 01\.01\./.test(t2), t2.replace(/\n/g, ' | '));
    ok('Obračun koristi novi procenat (30%)', await p.evaluate(() => { const a = __rp7.S.apts[0]; return contractFor(a.id, todayISO()).pct === 30 && contractFor(a.id, todayISO()).kombinovano === false }));
    await p.screenshot({ path: OUT + 'D3-kartica.png' });
    ok('Nema grešaka', !err.length, err.join(' | '));
  } catch (e) { console.log('TEST PAO', e.message); ok('Test bez pada', false, e.message) }
  await b.close(); const f = R.filter(x => x.r === 'FAIL').length; console.log(`UKUPNO: ${R.length - f} PASS, ${f} FAIL`); process.exit(f ? 1 : 0);
})();
