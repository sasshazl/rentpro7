// Test: novi prozor rezervacije (tip, kanal, status kao dugmad, gosti +/−, noći, cena po noći) – čuvanje radi kao ranije.
const { chromium } = require('playwright');
const fs = require('fs');
const OUT = process.env.RP7_OUT || require('path').join(__dirname, 'snimci') + '/'; fs.mkdirSync(OUT, { recursive: true });
const FAKE = fs.readFileSync(__dirname + '/fake-supabase.js', 'utf8');
const R = []; const ok = (t, u, d = '') => { R.push({ t, r: u ? 'PASS' : 'FAIL' }); console.log((u ? 'PASS ' : 'FAIL ') + t + (d ? ' · ' + d : '')) };
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 412, height: 900 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); await ctx.addInitScript(FAKE);
  const p = await ctx.newPage(); const err = []; p.on('pageerror', e => err.push(e.message));
  try {
    await p.goto('http://localhost:8090/'); await p.click('#uvod-kreni'); await p.waitForSelector('.lg-card');
    await p.click('.lg-tabs >> text=Nova agencija'); await p.fill('#lg_a', 'ZPM'); await p.fill('#lg_i', 'Saša J.'); await p.fill('#lg_m', 's@zpm.rs'); await p.fill('#lg_p', 'lozinka123'); await p.fill('#lg_p2', 'lozinka123'); await p.click('button:has-text("Registruj se")');
    await p.waitForFunction(() => window.Cloud && Cloud._stanje().faza === 'app', null, { timeout: 20000 }); await p.waitForTimeout(2800); await p.evaluate(() => closeM());
    await p.evaluate(() => { const S = __rp7.S; S.owners.push({ id: 'o1', name: 'Slobodan S.', email: 's@s.rs', phone: '', active: true }); S.apts.push({ id: 'a1', code: '028', building: 'Binis', m2: 38, ownerId: 'o1', cap: 4 }); S.contracts.push({ id: 'k1', aptId: 'a1', version: 1, from: '2026-01-01', paket: 'full', pct: 35, base: 'bruto', minFee: 0, kombinovano: true }); save() });
    await p.click('.mbn-p'); await p.waitForSelector('#bk');
    ok('Prozor ima ❌ i ✅', await p.evaluate(() => !!document.querySelector('#modal .mx, #modal [onclick*="closeM"]') && !!document.getElementById('mok')));
    await p.fill('#b_from', '2027-01-02'); await p.dispatchEvent('#b_from', 'change'); await p.fill('#b_to', '2027-01-05'); await p.dispatchEvent('#b_to', 'change');
    ok('Broj noći se računa (3 noći)', await p.evaluate(() => /3/.test(document.getElementById('bk_n').textContent)));
    await p.click('.bk-g button[aria-label="više"]'); await p.click('.bk-g button[aria-label="više"]'); await p.click('.bk-g button[aria-label="više"]'); await p.click('.bk-g button[aria-label="više"]');
    ok('Gosti +/− ne prelaze kapacitet (4)', await p.inputValue('#b_g') === '4');
    await p.fill('#b_name', 'Radislav Pavlović'); await p.click('.bk-ch button:has-text("Booking")'); await p.fill('#b_ext', 'B778899');
    await p.fill('#b_price', '270'); await p.dispatchEvent('#b_price', 'input');
    ok('Cena po noći (270 € / 3 = 90 €)', await p.evaluate(() => /90/.test(document.getElementById('bk_po').textContent)));
    await p.fill('#b_fee', '40,50'); await p.click('.bk-st button:has-text("Potvrđena")');
    ok('Zaglavlje prikazuje gosta, apartman i datume', await p.evaluate(() => { const t = document.getElementById('bk_h').innerText; return /Radislav/.test(t) && /Binis 028/.test(t) && /02\.01/.test(t) }));
    await p.screenshot({ path: OUT + 'H0-rezervacija-telefon.png' });
    await p.evaluate(() => document.querySelector('#modal .mb, #modal .modal-b, #modal [class*="body"]')?.scrollTo(0, 600)); await p.evaluate(() => document.querySelector('#bk .bk-s:nth-of-type(3)')?.scrollIntoView()); await p.waitForTimeout(200);
    await p.screenshot({ path: OUT + 'H1-rezervacija-telefon-2.png' });
    await p.click('#mok'); await p.waitForTimeout(400);
    const s = await p.evaluate(() => { const b = __rp7.S.bookings.find(x => x.guestName === 'Radislav Pavlović'); return b && { ch: b.channel, g: b.guests, p: b.price, f: b.platformFee, ext: b.extId, st: b.status, t: b.type, et: b.etur } });
    ok('Sačuvano tačno: Booking, 4 gosta, 270 €, provizija 40,50 €', s && s.ch === 'Booking' && s.g === 4 && s.p === 27000 && s.f === 4050 && s.ext === 'B778899' && s.st === 'potvrdjena' && s.t === 'gost', JSON.stringify(s));
    // izmena postojeće + tamna tema
    await p.evaluate(() => { document.documentElement.dataset.theme = 'dark'; U.theme = 'dark' });
    await p.evaluate(() => editBooking(__rp7.S.bookings[0].id)); await p.waitForSelector('#bk');
    ok('Postojeća rezervacija se otvara sa svojim vrednostima', await p.evaluate(() => V('b_ch') === 'Booking' && V('b_name') === 'Radislav Pavlović' && document.querySelector('.bk-ch button.on').textContent === 'Booking'));
    await p.screenshot({ path: OUT + 'H2-rezervacija-tamna.png' });
    await p.click('.bk-st button:has-text("prijavljen") >> nth=0'); await p.click('#mok'); await p.waitForTimeout(300);
    ok('eTurista evidencija se čuva', await p.evaluate(() => __rp7.S.bookings[0].etur === 'nije prijavljen' || __rp7.S.bookings[0].etur === 'prijavljen'));
    // blokada vlasnika
    await p.click('.mbn-p'); await p.waitForSelector('#bk'); await p.click('#bk_tip button:has-text("Boravak vlasnika")');
    ok('Boravak vlasnika sakriva gosta i cenu', await p.evaluate(() => getComputedStyle(document.querySelector('.bk-gost')).display === 'none'));
    await p.fill('#b_from', '2027-02-10'); await p.fill('#b_to', '2027-02-12'); await p.click('#mok'); await p.waitForTimeout(300);
    ok('Boravak vlasnika sačuvan bez cene', await p.evaluate(() => __rp7.S.bookings.some(b => b.type === 'vlasnik' && b.price === 0 && b.from === '2027-02-10')));
    // konflikt i dalje radi
    await p.click('.mbn-p'); await p.waitForSelector('#bk'); await p.fill('#b_from', '2027-01-03'); await p.fill('#b_to', '2027-01-04'); await p.fill('#b_name', 'Neko'); await p.click('#mok'); await p.waitForTimeout(300);
    ok('Preklapanje termina i dalje odbijeno', await p.evaluate(() => /Konflikt termina/.test(document.getElementById('modal').innerText)));
    await p.evaluate(() => closeM());
    ok('Nema grešaka', !err.length, err.join(' | '));
  } catch (e) { console.log('TEST PAO', e.message); ok('Test bez pada', false, e.message) }
  await b.close(); const f = R.filter(x => x.r === 'FAIL').length; console.log(`UKUPNO: ${R.length - f} PASS, ${f} FAIL`); process.exit(f ? 1 : 0);
})();
