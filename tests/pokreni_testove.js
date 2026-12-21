// Pokreće sve automatske testove (lokalni server + test baza u pregledaču).
// Napomena: ovi testovi NE diraju pravu bazu – koriste tests/fake-supabase.js.
const { spawn } = require('child_process');
const path = require('path');
const http = require('http'); const fs = require('fs');
const root = path.join(__dirname, '..', 'public');
const tipovi = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
const srv = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith(path.sep)) f += 'index.html'; fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end() } else { r.writeHead(200, { 'Content-Type': tipovi[path.extname(f)] || 'application/octet-stream' }); r.end(d) } }) });
const pokreni = t => new Promise(ok => { console.log('\n=== ' + t + ' ==='); spawn(process.execPath, [path.join(__dirname, t)], { stdio: 'inherit' }).on('exit', k => ok(k)) });
srv.listen(8090, async () => {
  let greske = 0;
  const lista = process.argv.slice(2).length ? process.argv.slice(2) : ['t1_admin.js', 't2_uloge.js', 't3_obracuni.js', 't4_prazna_agencija.js', 't5_cene_kalendar.js', 't6_obavestenja.js', 't7_push_sw.js', 't8_nazad_meni.js', 't9_pocetna.js', 't10_ugovor_kartica.js', 't11_inventar.js', 't12_bezbednost.js', 't13_kontrola_zalihe.js', 't14_mobilni_pregled.js', 't15_rezervacija_prozor.js', 't16_rad_osoblja.js', 't17_naplata.js'];
  for (const t of lista) if (await pokreni(t)) greske++;
  srv.close(); console.log(greske ? `\n${greske} test fajl(ova) NIJE prošlo.` : '\nSvi testovi su prošli.'); process.exit(greske ? 1 : 0);
});
