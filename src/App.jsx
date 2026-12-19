import { createContext, useContext, useEffect, useState, useCallback } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import { supabase } from './supabase'
import Prijava from './stranice/Prijava'
import Registracija from './stranice/Registracija'
import Okvir from './stranice/Okvir'
import Pocetna from './stranice/Pocetna'
import Korisnici from './stranice/Korisnici'
import Agencija from './stranice/Agencija'
import MojProfil, { NovaLozinka } from './stranice/MojProfil'
import Uvod from './stranice/Uvod'

const AuthCtx = createContext(null)
export const useAuth = () => useContext(AuthCtx)

export default function App() {
  const [sesija, setSesija] = useState(undefined)
  const [profil, setProfil] = useState(null)
  const [agencija, setAgencija] = useState(null)
  const [ucitava, setUcitava] = useState(true)
  const [oporavak, setOporavak] = useState(false)
  const [kreni, setKreni] = useState(false)
  const pokreni = useCallback(() => setKreni(true), [])

  const ucitajProfil = useCallback(async (s) => {
    if (!s) { setProfil(null); setAgencija(null); setUcitava(false); return }
    setUcitava(true)
    const { data: p } = await supabase.from('profili').select('*').eq('id', s.user.id).maybeSingle()
    setProfil(p)
    if (p) {
      const { data: a } = await supabase.from('agencije').select('*').eq('id', p.agencija_id).maybeSingle()
      setAgencija(a)
    }
    setUcitava(false)
  }, [])

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSesija(data.session); ucitajProfil(data.session) })
    const { data: sub } = supabase.auth.onAuthStateChange((dog, s) => {
      setSesija(s)
      if (dog === 'PASSWORD_RECOVERY') setOporavak(true)
      if (dog === 'SIGNED_IN' || dog === 'SIGNED_OUT' || dog === 'USER_UPDATED') setTimeout(() => ucitajProfil(s), 0)
    })
    return () => sub.subscription.unsubscribe()
  }, [ucitajProfil])

  const osvezi = () => ucitajProfil(sesija)
  const odjava = () => supabase.auth.signOut()

  // Uvodni ekran pri svakom pokretanju (osim kad korisnik dolazi sa linka za novu lozinku)
  if (!kreni && !oporavak) return <Uvod onKreni={pokreni} />

  if (sesija === undefined || (sesija && ucitava && !profil)) {
    return <div className="centar"><div className="ucitavanje">Učitavanje…</div></div>
  }

  const ctx = { sesija, profil, agencija, osvezi, odjava }

  if (!sesija) {
    return (
      <AuthCtx.Provider value={ctx}>
        <Routes>
          <Route path="/registracija" element={<Registracija />} />
          <Route path="*" element={<Prijava />} />
        </Routes>
      </AuthCtx.Provider>
    )
  }

  if (!profil) {
    return (
      <div className="centar">
        <div className="kartica uska">
          <h2>Nalog nije povezan</h2>
          <p>Vaš nalog nema profil u agenciji. Obratite se agenciji koja vas je pozvala.</p>
          <div className="dugmad"><button className="dugme" onClick={odjava}>Odjava</button></div>
        </div>
      </div>
    )
  }

  if (!profil.aktivan) {
    return (
      <div className="centar">
        <div className="kartica uska">
          <h2>Nalog je isključen</h2>
          <p>Agencija je privremeno isključila vaš nalog. Obratite se agenciji.</p>
          <div className="dugmad"><button className="dugme" onClick={odjava}>Odjava</button></div>
        </div>
      </div>
    )
  }

  const admin = profil.uloga === 'admin'
  return (
    <AuthCtx.Provider value={ctx}>
      <Routes>
        <Route element={<Okvir />}>
          <Route path="/" element={<Pocetna />} />
          <Route path="/profil" element={<MojProfil />} />
          {admin && <Route path="/korisnici" element={<Korisnici />} />}
          {admin && <Route path="/agencija" element={<Agencija />} />}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
      {oporavak && <NovaLozinka naslov="Postavite novu lozinku" onZatvori={() => setOporavak(false)} />}
    </AuthCtx.Provider>
  )
}
