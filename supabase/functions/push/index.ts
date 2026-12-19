// RENT PRO 7 · Edge funkcija „push": šalje push obaveštenje o novoj ili otkazanoj rezervaciji.
// Poziva je samo okidač u bazi (zaglavlje x-rp7-tajna). Ključevi se čitaju iz baze (private.podesavanja).
import { createClient } from "npm:@supabase/supabase-js@2.49.4";
import webpush from "npm:web-push@3.6.7";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
let konf: Record<string, string> | null = null;
const odg = (s: number, o: unknown) => new Response(JSON.stringify(o), { status: s, headers: { "Content-Type": "application/json" } });
const dd = (d?: string) => (d ? d.slice(8, 10) + "." + d.slice(5, 7) + "." : "");

Deno.serve(async (req) => {
  try {
    if (req.method !== "POST") return odg(405, { greska: "metod" });
    if (!konf) { const { data, error } = await sb.rpc("push_konfig"); if (error) throw error; konf = data as Record<string, string>; }
    const t = req.headers.get("x-rp7-tajna") || "";
    if (!konf?.push_tajna || t.length !== konf.push_tajna.length || t !== konf.push_tajna) return odg(401, { greska: "zabranjeno" });
    const { dogadjaj, agencija_id, id } = await req.json();
    if (!["nova", "otkazana"].includes(dogadjaj) || !agencija_id || !id) return odg(400, { greska: "podaci" });

    const { data: ag } = await sb.from("agencije").select("aktivna").eq("id", agencija_id).maybeSingle();
    if (!ag?.aktivna) return odg(200, { poslato: 0 });
    const { data: z } = await sb.from("zapisi").select("podaci,owner_id,izmenio").eq("agencija_id", agencija_id).eq("vrsta", "bookings").eq("id", id).maybeSingle();
    if (!z) return odg(200, { poslato: 0 });
    const b = z.podaci || {};
    if (dogadjaj === "otkazana" && b.status !== "otkazana") return odg(200, { poslato: 0 });
    const { data: apt } = await sb.from("zapisi").select("podaci,owner_id").eq("agencija_id", agencija_id).eq("vrsta", "apts").eq("id", b.aptId).maybeSingle();
    const vlasnik = z.owner_id || apt?.owner_id || apt?.podaci?.ownerId || null;

    // primaoci: administratori i recepcija agencije + vlasnik tog apartmana; ne onaj ko je uneo izmenu
    const { data: ljudi } = await sb.from("profili").select("id,uloga,vlasnik_id").eq("agencija_id", agencija_id).eq("aktivan", true);
    const ids = (ljudi || []).filter((p) => p.id !== z.izmenio && (["admin", "recepcija"].includes(p.uloga) || (p.uloga === "vlasnik" && vlasnik && p.vlasnik_id === vlasnik))).map((p) => p.id);
    if (!ids.length) return odg(200, { poslato: 0 });
    const { data: pret } = await sb.from("push_pretplate").select("endpoint,p256dh,auth,user_id").eq("agencija_id", agencija_id).in("user_id", ids);
    if (!pret?.length) return odg(200, { poslato: 0 });

    const gost = b.type === "vlasnik" ? "Boravak vlasnika" : b.type === "odrzavanje" ? "Održavanje" : (b.guestName || "Gost");
    const telo = `${gost} · ${apt?.podaci?.code || ""} · ${dd(b.from)}–${dd(b.to)}${b.channel ? " · " + b.channel : ""}${dogadjaj === "nova" && b.cBy ? " · uneo/la: " + b.cBy : ""}`;
    const poruka = JSON.stringify({ title: (dogadjaj === "nova" ? "Nova rezervacija" : "Rezervacija otkazana") + (b.code ? " " + b.code : ""), body: telo, tag: "rez-" + id + (dogadjaj === "otkazana" ? "-x" : ""), url: "./" });

    webpush.setVapidDetails(konf.push_vapid_sub, konf.push_vapid_pub, konf.push_vapid_priv);
    let ok = 0; const losi: string[] = [];
    await Promise.all(pret.map(async (p) => {
      try { await webpush.sendNotification({ endpoint: p.endpoint, keys: { p256dh: p.p256dh, auth: p.auth } }, poruka, { TTL: 86400, urgency: "high" }); ok++; }
      catch (e) { const s = (e as { statusCode?: number }).statusCode; if (s === 404 || s === 410) losi.push(p.endpoint); }
    }));
    if (losi.length) await sb.from("push_pretplate").delete().in("endpoint", losi);
    return odg(200, { poslato: ok, uklonjeno: losi.length });
  } catch (e) {
    return odg(500, { greska: String((e as Error).message || e) });
  }
});
