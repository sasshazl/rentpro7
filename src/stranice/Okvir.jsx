import { useState } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '../App'
import { NAZIV_ULOGE } from '../supabase'
import { Logo, Prozor } from '../komponente'

export default function Okvir() {
  const { profil, agencija, odjava } = useAuth()
  const [meni, setMeni] = useState(false)
  const [pitaOdjavu, setPitaOdjavu] = useState(false)
  const admin = profil.uloga === 'admin'

  const stavke = [
    { to: '/', ikona: '🏠', tekst: 'Početna' },
    ...(admin ? [
      { to: '/korisnici', ikona: '👥', tekst: 'Korisnici' },
      { to: '/agencija', ikona: '🏢', tekst: 'Agencija' },
    ] : []),
    { to: '/profil', ikona: '👤', tekst: 'Moj profil' },
  ]

  return (
    <div className="okvir">
      <aside className={'meni' + (meni ? ' otvoren' : '')}>
        <Logo mali />
        <div className="meni-agencija">{agencija?.naziv}</div>
        <nav>
          {stavke.map((s) => (
            <NavLink key={s.to} to={s.to} end onClick={() => setMeni(false)}>
              <span>{s.ikona}</span> {s.tekst}
            </NavLink>
          ))}
        </nav>
        <div className="meni-dno">
          <div className="ja">
            <b>{profil.ime || profil.email}</b>
            <span>{NAZIV_ULOGE[profil.uloga]}</span>
          </div>
          <button className="dugme sporedno puno" onClick={() => setPitaOdjavu(true)}>Odjava</button>
        </div>
      </aside>
      {meni && <div className="meni-senka" onClick={() => setMeni(false)} />}
      <main className="sadrzaj">
        <header className="traka">
          <button className="ikona hamburger" onClick={() => setMeni(true)} aria-label="Meni">☰</button>
          <span className="traka-naziv">{agencija?.naziv}</span>
        </header>
        <Outlet />
      </main>
      {pitaOdjavu && (
        <Prozor naslov="Odjava" potvrdaTekst="Odjavi me" onZatvori={() => setPitaOdjavu(false)} onPotvrdi={odjava}>
          <p>Da li želite da se odjavite?</p>
        </Prozor>
      )}
    </div>
  )
}
