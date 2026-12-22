// Moj Novčanik – push server (Cloudflare Worker + KV + cron)
const enc = new TextEncoder();
function b64u(buf) { let s = ''; const b = new Uint8Array(buf); for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
function ub64(s) { s = String(s).replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; const bin = atob(s); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; }
function cat() { let n = 0; for (const x of arguments) n += x.length; const o = new Uint8Array(n); let p = 0; for (const x of arguments) { o.set(x, p); p += x.length; } return o; }
async function hmac(key, data) { const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); return new Uint8Array(await crypto.subtle.sign('HMAC', k, data)); }
export async function encryptPayload(sub, payload) {
  const ua = ub64(sub.keys.p256dh), auth = ub64(sub.keys.auth);
  const kp = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const asPub = new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', ua, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, kp.privateKey, 256));
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const prkKey = await hmac(auth, shared);
  const ikm = (await hmac(prkKey, cat(enc.encode('WebPush: info\0'), ua, asPub, new Uint8Array([1])))).slice(0, 32);
  const prk = await hmac(salt, ikm);
  const cek = (await hmac(prk, cat(enc.encode('Content-Encoding: aes128gcm\0'), new Uint8Array([1])))).slice(0, 16);
  const nonce = (await hmac(prk, cat(enc.encode('Content-Encoding: nonce\0'), new Uint8Array([1])))).slice(0, 12);
  const k = await crypto.subtle.importKey('raw', cek, { name: 'AES-GCM' }, false, ['encrypt']);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, k, cat(enc.encode(payload), new Uint8Array([2]))));
  return cat(salt, new Uint8Array([0, 0, 16, 0]), new Uint8Array([65]), asPub, ct);
}
export async function vapidAuth(endpoint, env) {
  const aud = new URL(endpoint).origin;
  const h = b64u(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const c = b64u(enc.encode(JSON.stringify({ aud: aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: 'https://moj-novcanik.pages.dev' })));
  const key = await crypto.subtle.importKey('jwk', JSON.parse(env.VAPID_PRIVATE_JWK), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(h + '.' + c)));
  return 'vapid t=' + h + '.' + c + '.' + b64u(sig) + ', k=' + env.VAPID_PUBLIC;
}
async function sendPush(sub, data, env) {
  const body = await encryptPayload(sub, JSON.stringify(data));
  const r = await fetch(sub.endpoint, { method: 'POST', headers: { 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', 'TTL': '86400', 'Urgency': 'normal', 'Authorization': await vapidAuth(sub.endpoint, env) }, body: body });
  return r.status;
}
function todayBG() { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Belgrade', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); }
function dayDiff(a, b) { return Math.round((Date.parse(a + 'T00:00:00Z') - Date.parse(b + 'T00:00:00Z')) / 864e5); }
function fill(s, o) { s = String(s || ''); for (const k in o) s = s.replace('{' + k + '}', o[k]); return s; }
export function compute(r, td) {
  const out = [], T = r.tx || {}, mk = td.slice(0, 7);
  for (const b of r.books || []) {
    for (const it of b.items || []) {
      const d = dayDiff(it.d, td); if (isNaN(d) || d > r.days || d < -30) continue;
      const key = 'd|' + it.id + '|' + it.d + '|' + (d < 0 ? 'late' : 'due'); if (r.sent[key]) continue;
      const when = d < 0 ? fill(T.late, { n: -d }) : d === 0 ? T.today : (d === 1 && T.tom ? T.tom : fill(T.inn, { n: d }));
      out.push({ key: key, title: fill(T.dueT, { n: it.nm }), body: it.vT + ' · ' + when + ' (' + it.dT + ')' });
    }
    if (r.low > 0 && b.month === mk && b.act && b.bal < r.low) {
      const key = 'l|' + b.id + '|' + mk;
      if (!r.sent[key]) out.push({ key: key, title: fill(T.lowT, { v: r.lowT }), body: fill(fill(T.lowB, { b: b.name }), { v: b.balT }) });
    }
  }
  return out;
}
async function runOne(env, key, r, td) {
  const list = compute(r, td); if (!list.length) return 0;
  let n = 0, gone = false;
  for (const x of list) {
    const st = await sendPush(r.sub, { title: x.title, body: x.body, tag: x.key }, env);
    if (st === 404 || st === 410) { gone = true; break; }
    if (st >= 200 && st < 300) { r.sent[x.key] = td; n++; }
  }
  if (gone) { await env.MN.delete(key); return -1; }
  const lim = new Date(Date.now() - 90 * 864e5).toISOString().slice(0, 10);
  for (const k in r.sent) if (r.sent[k] < lim) delete r.sent[k];
  if (n) await env.MN.put(key, JSON.stringify(r));
  return n;
}
// ---- Fiskalni račun (SUF PURS) ----
const RC_SEC = '========================================', RC_SUB = '----------------------------------------';
const rcNum = s => { s = String(s || '').trim().replace(/\s/g, ''); if (!s) return 0; if (s.indexOf(',') >= 0) s = s.replace(/\./g, '').replace(',', '.'); return parseFloat(s) || 0; };
const rcEnt = s => String(s || '').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&#(\d+);/g, (m, n) => String.fromCharCode(+n)).replace(/&#x([0-9a-f]+);/gi, (m, n) => String.fromCharCode(parseInt(n, 16)))
  .replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
const RC_UNIT = /(?:\s+|\s*[\/\\]\s*|\s*[(\[])\(?\[?(kom|kom\.|kg|kgr|gr|g|l|lit|lit\.|kut|por|m|pce|pak|ko|fl|ком|ком\.|кг|кгр|гр|л|лит|кут|пор|м|ко|фл|пак)[)\]]?\.?$/i;
function rcParse(journal) {
  const j = String(journal || '').replace(/\r\n?/g, '\n');
  const secs = j.split(RC_SEC);
  if (secs.length < 3) throw new Error('format');
  // stope poreza
  const rates = {};
  for (let k = 2; k < secs.length; k++) {
    if (!/^\s*Ознака/.test(secs[k])) continue;
    for (const ln of secs[k].trim().split('\n').slice(1)) {
      if (ln.indexOf('----') === 0) break;
      const p = ln.trim().split(/\s{2,}/); if (p.length >= 3) rates[p[0]] = rcNum(String(p[2]).replace('%', ''));
    }
    break;
  }
  const body = secs[1].split(RC_SUB);
  const lines = body[0].trim().split('\n');
  const items = []; let nm = '';
  for (let i = 0; i < lines.length; i++) {
    const ln = lines[i];
    if (i === 0 && /Назив|Naziv/.test(ln)) continue;
    const m = ln.match(/^\s*(-?[0-9.,]+)\s+(-?[0-9.,]+)\s+(-?[0-9.,]+)\s*$/);
    if (!m) { nm += (nm && ln.length < 38 && !/\s$/.test(nm) ? ' ' : '') + ln; continue; }
    let name = nm.trim().replace(/\s+/g, ' '); nm = '';
    let tax = '', unit = '';
    const tm = name.match(/\s*\(([^()\s]{1,2})\)\s*$/); if (tm) { tax = tm[1]; name = name.slice(0, tm.index).trim(); }
    const um = name.match(RC_UNIT); if (um) { unit = um[1].replace('.', '').toUpperCase(); name = name.slice(0, um.index).trim(); }
    name = name.replace(/\/(KOM|KG|L|KO|ком|кг|л)\/\d+$/i, '').replace(/^\[?\d{3,}\]?\s*[,\- ]\s*/, '').replace(/\s*[\/\\,\-]$/, '').trim();
    items.push({ name: name || '?', qty: rcNum(m[2]), unit: unit, price: rcNum(m[1]), total: rcNum(m[3]), tax: tax, vat: tax in rates ? rates[tax] : null });
  }
  // zaglavlje i iznosi
  const head = secs[0].split('\n').map(s => s.trim()).filter(Boolean);
  const kv = {}; for (const s of secs) for (const ln of s.split('\n')) { const p = ln.split(/:\s+/); if (p.length === 2) kv[p[0].trim()] = p[1].trim(); }
  return { items, rates, head, kv };
}
function rcDateBG(iso) {
  try { const d = new Date(iso); if (isNaN(d)) return ''; return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Belgrade', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d); } catch (e) { return ''; }
}
function rcFromKV(p) {
  const t = p.kv['ПФР време'] || ''; const m = t.match(/(\d{1,2})\.(\d{1,2})\.(\d{4})/);
  return m ? m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0') : '';
}
const RC_PM = { 0: 'other', 1: 'cash', 2: 'card', 3: 'other', 4: 'trans', 5: 'other', 6: 'ips', 7: 'other' };
function rcBuild(data, journal) {
  const p = rcParse(journal);
  const rq = (data && data.invoiceRequest) || {}, rs = (data && data.invoiceResult) || {};
  let store = (rq.businessName || '').trim(), loc = (rq.locationName || '').trim();
  if (!store && p.head.length > 2) store = p.head[2];
  if (!loc && p.head.length > 3) loc = p.head[3];
  loc = rcEnt(loc.replace(/^\d+-/, '')).trim(); store = rcEnt(store).trim();
  const pays = (rq.payments || []).slice().sort((a, b) => (b.amount || 0) - (a.amount || 0));
  const total = rs.totalAmount != null ? +rs.totalAmount : rcNum(p.kv['Укупан износ']);
  const refund = rq.transactionType === 1 || /РЕФУНДАЦИЈА/.test(journal) || !!p.kv['Укупна рефундација'];
  return {
    ok: true, store: store, loc: loc, tin: (rq.taxId || p.head[1] || '').trim(), city: (rq.administrativeUnit || '').trim(),
    date: rcDateBG(rs.sdcTime) || rcFromKV(p), time: rs.sdcTime || '', no: rs.invoiceNumber || p.kv['ПФР број рачуна'] || '',
    total: total || p.items.reduce((s, x) => s + x.total, 0), pm: pays.length ? (RC_PM[pays[0].paymentType] || 'other') : (p.kv['Готовина'] ? 'cash' : p.kv['Платна картица'] ? 'card' : 'other'),
    refund: refund, items: p.items.slice(0, 400), journal: String(journal || '').replace(/\r\n?/g, '\n').replace(/<br\s*\/?>/gi, '\n').replace(/<img[^>]*>/gi, '[[QR]]').replace(/[ \t]+\n/g, '\n').slice(0, 20000)
  };
}
async function rcFetch(url) {
  let u; try { u = new URL(String(url).trim()); } catch (e) { return { error: 'url' }; }
  if (u.protocol !== 'https:' || u.hostname !== 'suf.purs.gov.rs' || !/^\/v\/?$/.test(u.pathname) || !u.searchParams.get('vl')) return { error: 'url' };
  const ac = new AbortController(); const to = setTimeout(() => ac.abort(), 15000);
  try {
    const r = await fetch(u.toString(), { headers: { 'Accept': 'application/json', 'User-Agent': 'MojNovcanik/1.0' }, signal: ac.signal });
    const txt = await r.text();
    if (r.status === 200) {
      let d = null; try { d = JSON.parse(txt); } catch (e) {}
      if (d && d.journal) return rcBuild(d, d.journal);
      if (!d) { // HTML odgovor
        const m = txt.match(/<pre[^>]*>([\s\S]*?)<\/pre>/i);
        if (m) return rcBuild(null, rcEnt(m[1]));
      }
      if (d && d.isValid === false) return { error: 'invalid' };
    }
    return { error: 'suf', status: r.status };
  } catch (e) { return { error: e && e.name === 'AbortError' ? 'timeout' : 'suf' }; }
  finally { clearTimeout(to); }
}

const S = (v, n) => String(v == null ? '' : v).slice(0, n);
export default {
  async fetch(req, env) {
    const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' };
    const J = (o, s) => new Response(JSON.stringify(o), { status: s || 200, headers: Object.assign({ 'Content-Type': 'application/json' }, cors) });
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
    const u = new URL(req.url);
    try {
      if (u.pathname === '/vapid') return J({ key: env.VAPID_PUBLIC });
      if (req.method !== 'POST') return J({ ok: true, service: 'moj-novcanik-push' });
      const txt = await req.text(); if (txt.length > 120000) return J({ error: 'too big' }, 413);
      const b = JSON.parse(txt);
      if (u.pathname === '/racun') return J(await rcFetch(b.url));
      if (!b.id || !/^[a-z0-9]{8,40}$/i.test(b.id) || !b.secret || String(b.secret).length < 16) return J({ error: 'bad id' }, 400);
      const key = 'd:' + b.id; const old = await env.MN.get(key, 'json');
      if (old && old.secret !== b.secret) return J({ error: 'forbidden' }, 403);
      if (u.pathname === '/unsub') { await env.MN.delete(key); return J({ ok: true }); }
      if (u.pathname === '/sync') {
        if (!b.sub || !b.sub.endpoint || !/^https:\/\//.test(b.sub.endpoint) || !b.sub.keys || !b.sub.keys.p256dh || !b.sub.keys.auth) return J({ error: 'bad sub' }, 400);
        const tx = {}; for (const k of ['dueT', 'today', 'tom', 'inn', 'late', 'lowT', 'lowB']) tx[k] = S((b.tx || {})[k], 140);
        const r = { secret: S(b.secret, 80), sub: { endpoint: S(b.sub.endpoint, 1000), keys: { p256dh: S(b.sub.keys.p256dh, 200), auth: S(b.sub.keys.auth, 100) } },
          days: Math.min(30, Math.max(0, +b.days || 0)), low: +b.low || 0, lowT: S(b.lowT, 40), tx: tx,
          books: (b.books || []).slice(0, 20).map(x => ({ id: S(x.id, 40), name: S(x.name, 80), month: S(x.month, 7), act: !!x.act, bal: +x.bal || 0, balT: S(x.balT, 40),
            items: (x.items || []).slice(0, 300).map(i => ({ id: S(i.id, 40), nm: S(i.nm, 80), d: S(i.d, 10), vT: S(i.vT, 40), dT: S(i.dT, 40) })) })),
          sent: old && old.sent ? old.sent : {}, ts: Date.now() };
        await env.MN.put(key, JSON.stringify(r));
        if (b.run) { const n = await runOne(env, key, r, todayBG()); return J({ ok: true, sent: n }); }
        return J({ ok: true });
      }
      if (u.pathname === '/test') {
        if (!old) return J({ error: 'not found' }, 404);
        const st = await sendPush(old.sub, { title: S(b.title || 'Moj Novčanik', 80), body: S(b.body || 'OK', 200), tag: 'test' }, env);
        if (st === 404 || st === 410) await env.MN.delete(key);
        return J({ ok: st >= 200 && st < 300, status: st });
      }
      return J({ error: 'not found' }, 404);
    } catch (e) { return J({ error: String((e && e.message) || e) }, 500); }
  },
  async scheduled(ev, env) {
    const td = todayBG(); let cursor;
    do {
      const l = await env.MN.list({ prefix: 'd:', cursor: cursor });
      for (const k of l.keys) { const r = await env.MN.get(k.name, 'json'); if (r && r.sub) { try { await runOne(env, k.name, r, td); } catch (e) {} } }
      cursor = l.list_complete ? null : l.cursor;
    } while (cursor);
  }
};
