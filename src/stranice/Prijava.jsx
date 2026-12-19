import { useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase, prevedi } from '../supabase'
import { Polje, Poruka, Logo } from '../komponente'

export default function Prijava() {
  const [email, setEmail] = useState('')
  const [lozinka, setLozinka] = useState('')
  const [greska, setGreska] = useState('')
  const [info, setInfo] = useState('')
  const [zauzet, setZauzet] = useState(false)

  async function prijavi(e) {
    e.preventDefault()
    setGreska(''); setInfo(''); setZauzet(true)
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: lozinka })
    setZauzet(false)
    if (error) setGreska(prevedi(error))
  }

  async function zaboravljena() {
    setGreska(''); setInfo('')
    if (!email.trim()) { setGreska('Upišite email, pa kliknite „Zaboravljena lozinka".'); return }
    const opcije = location.protocol.startsWith('http') ? { redirectTo: location.origin + location.pathname } : {}
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), opcije)
    if (error) setGreska(prevedi(error))
    else setInfo('Poslali smo link za novu lozinku na ' + email.trim() + '.')
  }

  return (
    <div className="ulaz">
      <div className="ulaz-levo">
        <Logo />
        <h1>Upravljanje apartmanima, bez papira.</h1>
        <p>Rezervacije, čišćenje, izveštaji i obračun za vlasnike na jednom mestu.</p>
      </div>
      <form className="kartica ulaz-forma" onSubmit={prijavi}>
        <h2>Prijava</h2>
        <Polje oznaka="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <Polje oznaka="Lozinka" type="password" autoComplete="current-password" required value={lozinka} onChange={(e) => setLozinka(e.target.value)} />
        <Poruka>{greska}</Poruka>
        <Poruka tip="info">{info}</Poruka>
        <button className="dugme puno" disabled={zauzet}>{zauzet ? 'Prijavljujem…' : 'Prijavi se'}</button>
        <button type="button" className="link" onClick={zaboravljena}>Zaboravljena lozinka</button>
        <div className="razdelnik" />
        <p className="sitno">Nemate nalog? <Link to="/registracija">Registrujte se</Link></p>
      </form>
    </div>
  )
}
