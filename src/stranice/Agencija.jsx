import { useState } from 'react'
import { useAuth } from '../App'
import { supabase, prevedi } from '../supabase'
import { Polje, Poruka } from '../komponente'

export default function Agencija() {
  const { agencija, osvezi } = useAuth()
  const [f, setF] = useState({
    naziv: agencija?.naziv || '', pib: agencija?.pib || '', adresa: agencija?.adresa || '',
    telefon: agencija?.telefon || '', email: agencija?.email || '',
  })
  const [poruka, setPoruka] = useState({ tip: '', tekst: '' })
  const [zauzet, setZauzet] = useState(false)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  async function sacuvaj(e) {
    e.preventDefault()
    if (!f.naziv.trim()) return setPoruka({ tip: 'greska', tekst: 'Naziv agencije je obavezan.' })
    setZauzet(true)
    const { error } = await supabase.from('agencije').update({
      naziv: f.naziv.trim(), pib: f.pib.trim() || null, adresa: f.adresa.trim() || null,
      telefon: f.telefon.trim() || null, email: f.email.trim() || null,
    }).eq('id', agencija.id)
    setZauzet(false)
    if (error) return setPoruka({ tip: 'greska', tekst: prevedi(error) })
    setPoruka({ tip: 'info', tekst: 'Sačuvano.' })
    osvezi()
  }

  return (
    <div className="strana">
      <h1>Podaci agencije</h1>
      <p className="podnaslov">Ovi podaci se prikazuju na izveštajima za vlasnike</p>
      <form className="kartica forma" onSubmit={sacuvaj}>
        <Polje oznaka="Naziv agencije" required value={f.naziv} onChange={set('naziv')} />
        <div className="dva">
          <Polje oznaka="PIB" value={f.pib} onChange={set('pib')} />
          <Polje oznaka="Telefon" value={f.telefon} onChange={set('telefon')} />
        </div>
        <Polje oznaka="Adresa" value={f.adresa} onChange={set('adresa')} />
        <Polje oznaka="Email" type="email" value={f.email} onChange={set('email')} />
        <Poruka tip={poruka.tip}>{poruka.tekst}</Poruka>
        <div className="dugmad"><button className="dugme" disabled={zauzet}>✅ {zauzet ? 'Čuvam…' : 'Sačuvaj'}</button></div>
      </form>
    </div>
  )
}
