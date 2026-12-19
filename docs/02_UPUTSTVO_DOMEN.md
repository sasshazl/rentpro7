# Povezivanje domena · www.rentpro7.site.rs

## Stanje
- Registrar: **ddns.rs**, poddomen `rentpro7.site.rs`, aktivna 2FA zaštita.
- DNS zapis (već upisan):

| Tip | Naziv | Vrednost | TTL |
|---|---|---|---|
| CNAME | www | rentpro7.pages.dev | 5 min |

- U Cloudflare Pages projektu `rentpro7` dodat je prilagođeni domen `www.rentpro7.site.rs`.
- HTTPS sertifikat izdaje Cloudflare (Google Trust Services) automatski, besplatno, i sam ga obnavlja.

## Zašto „www", a ne samo rentpro7.site.rs
ddns.rs ne dozvoljava CNAME zapis na samom poddomenu (@): *„records cannot place CNAME at zone apex"*. Cloudflare Pages za spoljne domene traži CNAME, pa aplikacija radi na **www.rentpro7.site.rs**.

## Provera
1. Cloudflare → **Workers & Pages → rentpro7 → Custom domains**. Status treba da bude **Active**.
2. Dok je status *Pending* / *Initializing*, pregledač javlja da veza nije bezbedna. To je normalno dok se sertifikat ne izda (od nekoliko minuta do 24 h).
3. Aplikacija uvek radi i na **https://rentpro7.pages.dev**.

## Ako nekad promenite domen
1. Na ddns.rs (ili drugom registraru) dodajte CNAME `naziv → rentpro7.pages.dev`.
2. Cloudflare → rentpro7 → **Custom domains → Set up a domain** → upišite novi domen.
3. Supabase → Authentication → URL Configuration → dodajte novu adresu u Site URL / Redirect URLs.
