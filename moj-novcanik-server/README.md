# Moj Novčanik – push server

Cloudflare Worker `moj-novcanik-push` (https://moj-novcanik-push.sasa-jakovljevic0601.workers.dev).
- KV: `moj-novcanik-push` (binding `MN`)
- Tajna: `VAPID_PRIVATE_JWK`, javni ključ: `VAPID_PUBLIC`
- Cron: `0 6 * * *` (07:00 Beograd, zimsko vreme)

Ovaj folder se ne objavljuje na sajt; služi kao rezervna kopija koda servera.
