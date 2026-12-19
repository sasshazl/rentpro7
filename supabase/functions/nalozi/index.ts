// RENT PRO 7 CLOUD · serverska funkcija „nalozi"
// Administrator agencije pravi naloge (email + lozinka + uloga) i postavlja novu lozinku korisniku.
// Administratorski ključ (SUPABASE_SERVICE_ROLE_KEY) postoji samo na serveru, nikad u aplikaciji.
import { createClient } from "npm:@supabase/supabase-js@2.120.1";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const odg = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const ULOGE = ["admin", "vlasnik", "ciscenje", "recepcija"];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return odg({ greska: "Samo POST" }, 405);
  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: { user }, error: ue } = await admin.auth.getUser(jwt);
    if (ue || !user) return odg({ greska: "Niste prijavljeni." }, 401);
    const { data: ja } = await admin.from("profili").select("id,agencija_id,uloga,aktivan").eq("id", user.id).maybeSingle();
    if (!ja || !ja.aktivan || ja.uloga !== "admin") return odg({ greska: "NEMA_PRISTUPA" }, 403);
    const { data: ag } = await admin.from("agencije").select("aktivna").eq("id", ja.agencija_id).maybeSingle();
    if (!ag || !ag.aktivna) return odg({ greska: "NEMA_PRISTUPA" }, 403);

    const b = await req.json().catch(() => ({}));
    if (b.akcija === "napravi") {
      const email = String(b.email || "").trim().toLowerCase();
      const lozinka = String(b.lozinka || "");
      const ime = String(b.ime || "").trim().slice(0, 80);
      const uloga = String(b.uloga || "");
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return odg({ greska: "Email adresa nije ispravna." }, 400);
      if (lozinka.length < 8) return odg({ greska: "Lozinka mora imati najmanje 8 znakova." }, 400);
      if (!ULOGE.includes(uloga)) return odg({ greska: "Neispravna uloga." }, 400);
      let vlasnik = "";
      if (uloga === "vlasnik") {
        vlasnik = String(b.vlasnik_id || "");
        const { data: o } = await admin.from("zapisi").select("id").eq("agencija_id", ja.agencija_id).eq("vrsta", "owners").eq("id", vlasnik).maybeSingle();
        if (!o) return odg({ greska: "Vlasnik ne postoji u vašoj agenciji (sačekajte da se podaci sačuvaju pa probajte ponovo)." }, 400);
      }
      const { data: post } = await admin.from("profili").select("id").ilike("email", email).maybeSingle();
      if (post) return odg({ greska: "POSTOJI: nalog sa ovim emailom već postoji." }, 409);
      const { data, error } = await admin.auth.admin.createUser({
        email, password: lozinka, email_confirm: true,
        app_metadata: { rp7_agencija: ja.agencija_id, rp7_uloga: uloga, rp7_vlasnik: vlasnik, rp7_ime: ime },
        user_metadata: { ime },
      });
      if (error) return odg({ greska: /already|registered|exists/i.test(error.message) ? "POSTOJI: nalog sa ovim emailom već postoji." : error.message }, 400);
      return odg({ ok: true, id: data.user.id });
    }
    if (b.akcija === "lozinka") {
      const lozinka = String(b.lozinka || "");
      if (lozinka.length < 8) return odg({ greska: "Lozinka mora imati najmanje 8 znakova." }, 400);
      let q = admin.from("profili").select("id,agencija_id");
      q = b.id ? q.eq("id", String(b.id)) : q.ilike("email", String(b.email || "").trim());
      const { data: t } = await q.maybeSingle();
      if (!t || t.agencija_id !== ja.agencija_id) return odg({ greska: "Korisnik nije u vašoj agenciji." }, 404);
      if (t.id === ja.id) return odg({ greska: "Svoju lozinku menjate u Podešavanja → Moj nalog." }, 400);
      const { error } = await admin.auth.admin.updateUserById(t.id, { password: lozinka });
      if (error) return odg({ greska: error.message }, 400);
      return odg({ ok: true });
    }
    return odg({ greska: "Nepoznata akcija." }, 400);
  } catch (e) {
    return odg({ greska: String((e as Error)?.message || e) }, 500);
  }
});
