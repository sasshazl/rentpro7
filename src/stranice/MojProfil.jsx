import { useState } from 'react'
import { useAuth } from '../App'
import { supabase, prevedi, NAZIV_ULOGE } from '../supabase'
import { Polje, Poruka, Prozor } from '../komponente'

export default function MojProfil() {
  const { profil, osvezi } = useAuth()
  const [f, setF] = useState({ ime: profil.ime || '', telefon: profil.telefon || '' })
  const [poruka, setPoruka] = useState({ tip: '', tekst: '' })
  const [lozinka, setLozinka] = useState(false)
  const [zauzet, setZauzet] = useState(false)

  async function sacuvaj(e) {
    e.preventDefault()
    setZauzet(true)
    const { error } = await supabase.from('profili').update({ ime: f.ime.trim(), telefon: f.telefon.trim() || null }).eq('id', profil.id)
    setZauzet(false)
    if (error) return setPoruka({ tip: 'greska', tekst: prevedi(error) })
    setPoruka({ tip: 'info', tekst: 'Sačuvano.' })
    osvezi()
  }

  return (
    <div className="strana">
      <h1>Moj profil</h1>
      <p className="podnaslov">{profil.email} · {NAZIV_ULOGE[profil.uloga]}</p>
      <form className="kartica forma" onSubmit={sacuvaj}>
        <Polje oznaka="Ime i prezime" value={f.ime} onChange={(e) => setF({ ...f, ime: e.target.value })} />
        <Polje oznaka="Telefon" value={f.telefon} onChange={(e) => setF({ ...f, telefon: e.target.value })} />
        <Poruka tip={poruka.tip}>{poruka.tekst}</Poruka>
        <div className="dugmad">
          <button type="button" className="dugme sporedno" onClick={() => setLozinka(true)}>Promeni lozinku</button>
          <button className="dugme" disabled={zauzet}>✅ {zauzet ? 'Čuvam…' : 'Sačuvaj'}</button>
        </div>
      </form>
      {lozinka && <NovaLozinka onZatvori={() => setLozinka(false)} />}
    </div>
  )
}

export function NovaLozinka({ onZatvori, naslov = 'Nova lozinka' }) {
  const [l1, setL1] = useState('')
  const [l2, setL2] = useState('')
  const [greska, setGreska] = useState('')
  const [gotovo, setGotovo] = useState(false)
  const [zauzet, setZauzet] = useState(false)

  async function potvrdi() {
    if (gotovo) return onZatvori()
    setGreska('')
    if (l1.length < 6) return setGreska('Lozinka mora imati najmanje 6 znakova.')
    if (l1 !== l2) return setGreska('Lozinke se ne poklapaju.')
    setZauzet(true)
    const { error } = await supabase.auth.updateUser({ password: l1 })
    setZauzet(false)
    if (error) return setGreska(prevedi(error))
    setGotovo(true)
  }

  return (
    <Prozor naslov={naslov} potvrdaTekst={gotovo ? 'U redu' : 'Sačuvaj lozinku'} zauzet={zauzet} onZatvori={onZatvori} onPotvrdi={potvrdi}>
      {gotovo ? <Poruka tip="info">Lozinka je promenjena.</Poruka> : <>
        <Polje oznaka="Nova lozinka" type="password" autoComplete="new-password" value={l1} onChange={(e) => setL1(e.target.value)} />
        <Polje oznaka="Ponovite lozinku" type="password" autoComplete="new-password" value={l2} onChange={(e) => setL2(e.target.value)} />
        <Poruka>{greska}</Poruka>
      </>}
    </Prozor>
  )
}
