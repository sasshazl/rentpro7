import { useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase, prevedi } from '../supabase'
import { Polje, Poruka, Logo } from '../komponente'

export default function Registracija() {
  const [vrsta, setVrsta] = useState('agencija') // 'agencija' | 'pozivnica'
  const [f, setF] = useState({ agencija: '', ime: '', email: '', lozinka: '', lozinka2: '' })
  const [greska, setGreska] = useState('')
  const [gotovo, setGotovo] = useState('')
  const [zauzet, setZauzet] = useState(false)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  async function registruj(e) {
    e.preventDefault()
    setGreska('')
    if (f.lozinka.length < 6) return setGreska('Lozinka mora imati najmanje 6 znakova.')
    if (f.lozinka !== f.lozinka2) return setGreska('Lozinke se ne poklapaju.')
    if (vrsta === 'agencija' && !f.agencija.trim()) return setGreska('Upišite naziv agencije.')
    setZauzet(true)
    const meta = { ime: f.ime.trim() }
    if (vrsta === 'agencija') meta.agencija = f.agencija.trim()
    const opcije = { data: meta }
    if (location.protocol.startsWith('http')) opcije.emailRedirectTo = location.origin + location.pathname
    const { data, error } = await supabase.auth.signUp({ email: f.email.trim(), password: f.lozinka, options: opcije })
    setZauzet(false)
    if (error) return setGreska(prevedi(error))
    if (!data.session) setGotovo(f.email.trim())
  }

  if (gotovo) {
    return (
      <div className="centar">
        <div className="kartica uska">
          <Logo mali />
          <h2>Proverite email</h2>
          <p>Poslali smo link za potvrdu na <b>{gotovo}</b>. Otvorite ga, pa se prijavite.</p>
          <p className="sitno">Ako ne vidite poruku, pogledajte i folder „Spam".</p>
          <div className="dugmad"><Link className="dugme" to="/">Na prijavu</Link></div>
        </div>
      </div>
    )
  }

  return (
    <div className="ulaz">
      <div className="ulaz-levo">
        <Logo />
        <h1>Otvorite nalog za vašu agenciju.</h1>
        <p>Vlasnike i osoblje posle pozivate iz aplikacije. Oni se registruju istim emailom na koji ste poslali pozivnicu.</p>
      </div>
      <form className="kartica ulaz-forma" onSubmit={registruj}>
        <h2>Registracija</h2>
        <div className="prekidac">
          <button type="button" className={vrsta === 'agencija' ? 'akt' : ''} onClick={() => setVrsta('agencija')}>Nova agencija</button>
          <button type="button" className={vrsta === 'pozivnica' ? 'akt' : ''} onClick={() => setVrsta('pozivnica')}>Imam pozivnicu</button>
        </div>
        {vrsta === 'agencija'
          ? <Polje oznaka="Naziv agencije" required value={f.agencija} onChange={set('agencija')} placeholder="npr. Zlatibor Property Management" />
          : <p className="sitno">Upišite email na koji vam je agencija poslala pozivnicu. Nalog se automatski povezuje sa agencijom.</p>}
        <Polje oznaka="Ime i prezime" required value={f.ime} onChange={set('ime')} />
        <Polje oznaka="Email" type="email" autoComplete="email" required value={f.email} onChange={set('email')} />
        <Polje oznaka="Lozinka (najmanje 6 znakova)" type="password" autoComplete="new-password" required value={f.lozinka} onChange={set('lozinka')} />
        <Polje oznaka="Ponovite lozinku" type="password" autoComplete="new-password" required value={f.lozinka2} onChange={set('lozinka2')} />
        <Poruka>{greska}</Poruka>
        <button className="dugme puno" disabled={zauzet}>{zauzet ? 'Registrujem…' : 'Registruj se'}</button>
        <div className="razdelnik" />
        <p className="sitno">Već imate nalog? <Link to="/">Prijavite se</Link></p>
      </form>
    </div>
  )
}
