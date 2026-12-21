// Test: dugme Naplati – ceo iznos, delimično, poništavanje; obračun koristi paid.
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
    await p.evaluate(() => { const S = __rp7.S; S.owners.push({ id: 'o1', name: 'Slobodan S.', email: 's@s.rs', phone: '', active: true }); S.apts.push({ id: 'a1', code: '028', building: 'Binis', m2: 38, ownerId: 'o1', cap: 4 }); S.contracts.push({ id: 'k1', aptId: 'a1', version: 1, from: '2026-01-01', paket: 'full', pct: 35, base: 'bruto', minFee: 0, kombinovano: true });
      S.bookings.push({ id: 'b1', code: 'R-0001', aptId: 'a1', from: '2027-01-02', to: '2027-01-05', channel: 'Direktno', guests: 3, price: 15000, platformFee: 0, paid: 0, status: 'potvrdjena', type: 'gost', guestName: 'Radislav Pavlović', payVia: 'agencija', platformConfirmed: true, etur: 'nije prijavljen', note: '', extId: '' });
      S.bookings.push({ id: 'b2', code: 'R-0002', aptId: 'a1', from: '2026-12-30', to: '2027-01-02', channel: 'Direktno', guests: 4, price: 36000, platformFee: 0, paid: 0, status: 'potvrdjena', type: 'gost', guestName: 'Stefan Milenković', payVia: 'agencija', platformConfirmed: true, etur: 'nije prijavljen', note: '', extId: '' }); save(); go('rezervacije') });
    await p.waitForTimeout(400);
    ok('Na karticama je dugme „💵 Naplati"', await p.locator('.rz-pay').count() === 2);
    await p.evaluate(() => document.getElementById('toast').innerHTML=''); await p.locator('.rz').first().scrollIntoViewIfNeeded(); await p.locator('.rz').first().screenshot({ path: OUT + 'J0-rezervacije-naplati.png' });
    await p.locator('.rz:has-text("Radislav") .rz-pay').click(); await p.waitForSelector('#np_a');
    ok('Prozor naplate: preostalo 150 € i u RSD', await p.evaluate(() => /150,00 €/.test(document.querySelector('.np-h').innerText) && /RSD/.test(document.querySelector('.np-h').innerText)));
    await p.screenshot({ path: OUT + 'J1-naplata.png' });
    await p.click('#mok'); await p.waitForTimeout(300);
    ok('Ceo iznos: rezervacija plaćena u celosti', await p.evaluate(() => { const b = __rp7.S.bookings.find(x => x.id === 'b1'); return b.paid === 15000 && b.uplate.length === 1 && b.uplate[0].n === 'Gotovina' }));
    ok('Kartica pokazuje „✓ Plaćeno" i nema više dugmeta', await p.evaluate(() => { const c = [...document.querySelectorAll('.rz')].find(x => /Radislav/.test(x.innerText)); return /Plaćeno/.test(c.innerText) && !c.querySelector('.rz-pay') }));
    await p.locator('.rz:has-text("Stefan") .rz-pay').click(); await p.waitForSelector('#np_a');
    await p.click('#np_t button:has-text("Delimično")'); await p.fill('#np_a', '100'); await p.click('.bk-st button:has-text("Račun")'); await p.click('#mok'); await p.waitForTimeout(300);
    ok('Delimično: 100 € računom, preostalo 260 €', await p.evaluate(() => { const b = __rp7.S.bookings.find(x => x.id === 'b2'); return b.paid === 10000 && b.uplate[0].n === 'Račun / uplata' && payState(b).due === 26000 }));
    await p.locator('.rz:has-text("Stefan") .rz-pay').click(); await p.waitForSelector('#np_a'); await p.click('#np_t button:has-text("Delimično")'); await p.fill('#np_a', '500'); await p.click('#mok'); await p.waitForTimeout(200);
    ok('Iznos veći od preostalog je odbijen', await p.evaluate(() => /veći od preostalog/.test(document.getElementById('modal').innerText)));
    await p.click('button:has-text("Poništi poslednju uplatu")'); await p.waitForTimeout(300);
    ok('Poništavanje uplate vraća na „Nije plaćeno"', await p.evaluate(() => { const b = __rp7.S.bookings.find(x => x.id === 'b2'); return b.paid === 0 && b.uplate.length === 0 }));
    await p.waitForFunction(() => Cloud._stanje().pend === 0, null, { timeout: 15000 });
    ok('Uplate sačuvane na serveru', await p.evaluate(() => { const d = JSON.parse(localStorage.__fakedb); const z = d.zapisi.find(x => x.vrsta === 'bookings' && x.id === 'b1'); return z.podaci.paid === 15000 }));
    await p.evaluate(() => editBooking('b2')); await p.waitForSelector('#bk');
    ok('Dugme Naplati i u prozoru rezervacije', await p.evaluate(() => !!document.querySelector('#bk .rz-pay')));
    await p.evaluate(() => closeM());
    ok('Nema grešaka', !err.length, err.join(' | '));
  } catch (e) { console.log('TEST PAO', e.message); ok('Test bez pada', false, e.message) }
  await b.close(); const f = R.filter(x => x.r === 'FAIL').length; console.log(`UKUPNO: ${R.length - f} PASS, ${f} FAIL`); process.exit(f ? 1 : 0);
})();
