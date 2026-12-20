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
