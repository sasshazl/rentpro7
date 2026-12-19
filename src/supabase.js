import { createClient } from '@supabase/supabase-js'

// Javni (publishable) ključ je namenjen pregledaču i sme da bude u kodu.
// Podatke štite RLS pravila u bazi.
const URL = import.meta.env.VITE_SUPABASE_URL || 'https://vuwnbdsyagtmtnduzjgp.supabase.co'
const KLJUC = import.meta.env.VITE_SUPABASE_KEY || 'sb_publishable_6FSbhAvBaYDRr-tid-XJ-A_rbdv_P7Y'

export const supabase = createClient(URL, KLJUC)

// Prevod poruka Supabase-a na srpski
export function prevedi(greska) {
  const m = (greska?.message || String(greska || '')).toLowerCase()
  if (m.includes('invalid login')) return 'Pogrešan email ili lozinka.'
  if (m.includes('email not confirmed')) return 'Email još nije potvrđen. Otvorite link koji smo vam poslali.'
  if (m.includes('already registered') || m.includes('already been registered')) return 'Ovaj email je već registrovan. Prijavite se.'
  if (m.includes('password should be at least')) return 'Lozinka mora imati najmanje 6 znakova.'
  if (m.includes('rate limit') || m.includes('security purposes')) return 'Previše pokušaja. Sačekajte minut pa pokušajte ponovo.'
  if (m.includes('unable to validate email') || m.includes('invalid format')) return 'Email adresa nije ispravna.'
  if (m.includes('duplicate key') && m.includes('pozivnice')) return 'Za ovaj email već postoji aktivna pozivnica.'
  if (m.includes('sopstvenu ulogu')) return 'Ne možete menjati sopstvenu ulogu ili status.'
  if (m.includes('failed to fetch') || m.includes('network')) return 'Nema veze sa serverom. Proverite internet.'
  return greska?.message || 'Došlo je do greške.'
}

export const NAZIV_ULOGE = { admin: 'Agencija (admin)', vlasnik: 'Vlasnik', osoblje: 'Osoblje' }
