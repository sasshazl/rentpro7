// Test: obračuni u cloud verziji su identični originalnoj DEMO v1.0 (isti podaci, isti dan).
// + fotografije zapisnika idu u skladište (ne kao Base64 u bazu) + izveštaji se otvaraju bez greške.
const { chromium } = require('playwright'); const fs = require('fs');
const FAKE = fs.readFileSync(__dirname + '/fake-supabase.js', 'utf8');
const R = []; const ok = (t, u, d = '') => { R.push({ t, r: u ? 'PASS' : 'FAIL', det: d }); console.log((u ? 'PASS ' : 'FAIL ') + t + (d ? ' · ' + d : '')) };
const PER = ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12'];
const racunaj = (per) => { const S = __rp7.S, o = {}; S.apts.forEach(a => per.forEach(p => { const r = __rp7.calc(a.id, p); delete r.aptId; o[a.code + '/' + p] = r })); const st = {}; S.statements.forEach(s => { st[s.no + '/v' + s.version] = { status: s.status, payable: s.snap.payable, agency: s.snap.agency, clean: s.snap.clean, net: s.snap.net } }); const isp = S.payouts.map(x => x.amount).sort((a, b) => a - b); return { o, st, isp } };
(async () => {
  const b = await chromium.launch();
  // 1) original
  const c0 = await b.newContext(); const p0 = await c0.newPage();
  await p0.goto('file://' + require('path').join(__dirname, 'original', 'RENT_PRO_7_demonew.html')); await p0.waitForFunction(() => window.__rp7 && __rp7.S && __rp7.S.apts.length === 30).catch(async e => { console.log('KORAK original', await p0.evaluate(() => document.body.innerText.slice(0, 200))); throw e });
  const orig = await p0.evaluate(racunaj, PER); console.log('original ok');
  // 2) cloud
  const c1 = await b.newContext(); await c1.addInitScript(FAKE); const p = await c1.newPage(); p.setDefaultTimeout(90000); p0.setDefaultTimeout(90000); const err = []; p.on('pageerror', e => err.push(e.message));
  await p.goto('http://localhost:8090/'); await p.click('#uvod-kreni'); await p.click('.lg-tabs >> text=Nova agencija');
  await p.fill('#lg_a', 'ZPM'); await p.fill('#lg_i', 'Test'); await p.fill('#lg_m', 't@zpm.rs'); await p.fill('#lg_p', 'lozinka123'); await p.fill('#lg_p2', 'lozinka123'); await p.click('button:has-text("Registruj se")');
  await p.waitForFunction(() => Cloud._stanje().faza === 'app').catch(async e => { console.log('KORAK registracija', await p.evaluate(() => JSON.stringify(Cloud._stanje()) + document.body.innerText.slice(0, 200))); throw e });
  await p.evaluate(() => Cloud.uvozDemo()); await p.click('#mok'); await p.waitForFunction(() => Cloud._stanje().base > 1000, null, { timeout: 20000 });
  await p.reload(); await p.click('#uvod-kreni'); await p.waitForFunction(() => Cloud._stanje().faza === 'app' && __rp7.S.apts.length === 30, null, { timeout: 15000 });
  const cl = await p.evaluate(racunaj, PER); console.log('cloud ok');
  let razl = []; for (const k of Object.keys(orig.o)) { if (JSON.stringify(orig.o[k]) !== JSON.stringify(cl.o[k])) razl.push(k) }
  ok(`Mesečni obračun identičan originalu (${Object.keys(orig.o).length} obračuna: 30 apartmana × 6 meseci)`, razl.length === 0 && Object.keys(cl.o).length === Object.keys(orig.o).length, razl.slice(0, 5).map(k => k + ' O=' + JSON.stringify(orig.o[k]) + ' C=' + JSON.stringify(cl.o[k])).join(', '));
  const stR = Object.keys(orig.st).filter(k => JSON.stringify(orig.st[k]) !== JSON.stringify(cl.st[k]));
  ok(`Snimljeni obračuni vlasnicima identični (${Object.keys(orig.st).length} obračuna, „Vlasniku za uplatu")`, stR.length === 0 && Object.keys(cl.st).length === Object.keys(orig.st).length, stR.slice(0, 5).join(', '));
  ok(`Isplate vlasnicima identične (${orig.isp.length} isplata)`, JSON.stringify(orig.isp) === JSON.stringify(cl.isp));
  const t38 = await p.evaluate(() => { const r = __rp7.calc('a038', '2026-11'); return { gross: r.gross, plat: r.plat, agency: r.agency, clean: r.clean, maint: r.maint, payable: r.payable } });
  ok('Primer 038 / novembar 2026 (Full Management 35%)', t38.gross === 120000 && t38.plat === 12000 && t38.agency === 42000, JSON.stringify(t38));
  // novi mesečni posao na cloud verziji daje isti rezultat kao na originalu
  const j0 = await p0.evaluate(() => { const S = __rp7.S; S.statements = S.statements.filter(s => s.period !== '2026-11'); const j = __rp7.runMonthlyJob('2026-12-01', true); return S.statements.filter(s => s.period === '2026-11').map(s => s.no + ':' + s.snap.payable + ':' + s.status).sort() });
  const j1 = await p.evaluate(() => { const S = __rp7.S; S.statements = S.statements.filter(s => s.period !== '2026-11'); __rp7.runMonthlyJob('2026-12-01', true); save(false); return S.statements.filter(s => s.period === '2026-11').map(s => s.no + ':' + s.snap.payable + ':' + s.status).sort() });
  ok('Ponovno pokretanje mesečnog obračuna (novembar) daje iste iznose kao original', JSON.stringify(j0) === JSON.stringify(j1), `${j1.length} obračuna`);
  await p.waitForFunction(() => Cloud._stanje().pend === 0, null, { timeout: 10000 });
  // novac se čuva u centima (celi brojevi) – bez grešaka zaokruživanja
  ok('Svi iznosi u bazi su celi brojevi u centima', await p.evaluate(() => { const S = __rp7.S; return S.bookings.every(b => Number.isInteger(b.price) && Number.isInteger(b.paid) && Number.isInteger(b.platformFee)) && S.expenses.every(e => Number.isInteger(e.amount)) && S.statements.every(s => Number.isInteger(s.snap.payable)) }));
  // 3) fotografija u zapisniku -> skladište
  const img = await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 400; c.height = 300; const g = c.getContext('2d'); g.fillStyle = '#21866B'; g.fillRect(0, 0, 400, 300); g.fillStyle = '#fff'; g.font = '40px sans-serif'; g.fillText('Test', 120, 160); for (let i = 0; i < 4000; i++) { g.fillStyle = `hsl(${i % 360},60%,50%)`; g.fillRect(Math.random() * 400, Math.random() * 300, 2, 2) } return c.toDataURL('image/jpeg', .9) });
  await p.evaluate(d => { const z = __rp7.S.zap[0]; z.photos = z.photos || []; z.photos.push({ d, cap: 'test', ts: nowStamp() }); save(false) }, img);
  await p.waitForFunction(() => Cloud._stanje().pend === 0, null, { timeout: 10000 });
  const db = await p.evaluate(() => { const d = JSON.parse(localStorage.__fakedb); const z = d.zapisi.find(x => x.vrsta === 'zap'); return { s: JSON.stringify(z.podaci), f: Object.keys(d.fajlovi) } });
  ok('Fotografija zapisnika je u skladištu kao WebP, ne kao Base64 u bazi', !db.s.includes('data:image') && db.s.includes('sb:') && db.f.some(f => f.endsWith('.webp')), db.f.join(', '));
  // 4) izveštaji i obračunski dokumenti
  await p.evaluate(() => { go('vlasnici') }); await p.waitForTimeout(300);
  await p.evaluate(() => { const a = __rp7.S.apts.find(x => x.code === '038'); openRep([a.id], '2026-11') }); await p.waitForTimeout(800);
  ok('Mesečni izveštaj vlasniku se otvara', await p.evaluate(() => !!document.querySelector('.rp-page')));
  await p.screenshot({ path: (process.env.RP7_OUT || __dirname + '/snimci/') + '60-izvestaj.png' });
  await p.evaluate(() => closeRep()); await p.evaluate(() => showStmt(__rp7.S.statements.find(s => s.period === '2026-11').id)); await p.waitForTimeout(400);
  ok('Obračun (dokument) se otvara', await p.evaluate(() => !!document.getElementById('modal').innerHTML));
  await p.evaluate(() => closeM());
  ok('Nema grešaka u kodu', err.length === 0, err.slice(0, 3).join(' | '));
  fs.writeFileSync(__dirname + '/rezultat_t3.json', JSON.stringify(R, null, 1));
  console.log(`UKUPNO: ${R.filter(x => x.r === 'PASS').length} PASS, ${R.filter(x => x.r === 'FAIL').length} FAIL`);
  await b.close();
})().catch(e => { console.error('TEST PAO', e.message); process.exit(1) });
