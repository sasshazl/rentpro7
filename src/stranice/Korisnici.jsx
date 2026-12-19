import { useEffect, useState, useCallback } from 'react'
import { useAuth } from '../App'
import { supabase, prevedi, NAZIV_ULOGE } from '../supabase'
import { Prozor, Polje, Poruka } from '../komponente'

export default function Korisnici() {
  const { profil } = useAuth()
  const [korisnici, setKorisnici] = useState([])
  const [pozivnice, setPozivnice] = useState([])
  const [greska, setGreska] = useState('')
  const [nova, setNova] = useState(null)      // forma za pozivnicu
  const [izmena, setIzmena] = useState(null)  // korisnik koji se menja
  const [brisanje, setBrisanje] = useState(null)
  const [zauzet, setZauzet] = useState(false)
  const [grProzor, setGrProzor] = useState('')

  const ucitaj = useCallback(async () => {
    const [k, p] = await Promise.all([
      supabase.from('profili').select('*').order('kreirano'),
      supabase.from('pozivnice').select('*').eq('iskoriscena', false).order('kreirano', { ascending: false }),
    ])
    if (k.error || p.error) setGreska(prevedi(k.error || p.error))
    setKorisnici(k.data || []); setPozivnice(p.data || [])
  }, [])
  useEffect(() => { ucitaj() }, [ucitaj])

  async function posaljiPozivnicu() {
    setGrProzor('')
    const email = nova.email.trim().toLowerCase()
    if (!/^\S+@\S+\.\S+$/.test(email)) return setGrProzor('Email adresa nije ispravna.')
    if (korisnici.some((k) => k.email.toLowerCase() === email)) return setGrProzor('Ovaj korisnik je već u agenciji.')
    setZauzet(true)
    const { error } = await supabase.from('pozivnice').insert({
      agencija_id: profil.agencija_id, email, ime: nova.ime.trim(), uloga: nova.uloga, kreirao: profil.id,
    })
    setZauzet(false)
    if (error) return setGrProzor(prevedi(error))
    setNova(null); ucitaj()
  }

  async function sacuvajIzmenu() {
    setGrProzor(''); setZauzet(true)
    const { error } = await supabase.from('profili')
      .update({ ime: izmena.ime.trim(), telefon: izmena.telefon || null, uloga: izmena.uloga, aktivan: izmena.aktivan })
      .eq('id', izmena.id)
    setZauzet(false)
    if (error) return setGrProzor(prevedi(error))
    setIzmena(null); ucitaj()
  }

  async function obrisiPozivnicu() {
    setZauzet(true)
    const { error } = await supabase.from('pozivnice').delete().eq('id', brisanje.id)
    setZauzet(false)
    if (error) setGreska(prevedi(error))
    setBrisanje(null); ucitaj()
  }

  const link = location.protocol.startsWith('http') ? location.origin + location.pathname + '#/registracija' : ''

  return (
    <div className="strana">
      <div className="strana-glava">
        <div>
          <h1>Korisnici</h1>
          <p className="podnaslov">Vlasnici i osoblje vaše agencije</p>
        </div>
        <button className="dugme" onClick={() => { setGrProzor(''); setNova({ ime: '', email: '', uloga: 'vlasnik' }) }}>+ Pozovi korisnika</button>
      </div>
      <Poruka>{greska}</Poruka>

      <div className="kartica tabela-omot">
        <table className="tabela">
          <thead><tr><th>Ime</th><th>Email</th><th>Telefon</th><th>Uloga</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {korisnici.map((k) => (
              <tr key={k.id}>
                <td data-l="Ime"><b>{k.ime || '—'}</b>{k.id === profil.id && <span className="znacka">vi</span>}</td>
                <td data-l="Email">{k.email}</td>
                <td data-l="Telefon">{k.telefon || '—'}</td>
                <td data-l="Uloga">{NAZIV_ULOGE[k.uloga]}</td>
                <td data-l="Status">{k.aktivan ? <span className="status ok">aktivan</span> : <span className="status ne">isključen</span>}</td>
                <td className="desno">
                  {k.id !== profil.id && <button className="dugme malo sporedno" onClick={() => { setGrProzor(''); setIzmena({ ...k }) }}>Izmeni</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2 className="naslov-sekcije">Poslate pozivnice</h2>
      {pozivnice.length === 0
        ? <p className="sitno">Nema pozivnica na čekanju.</p>
        : (
          <div className="kartica tabela-omot">
            <table className="tabela">
              <thead><tr><th>Ime</th><th>Email</th><th>Uloga</th><th>Poslato</th><th></th></tr></thead>
              <tbody>
                {pozivnice.map((p) => (
                  <tr key={p.id}>
                    <td data-l="Ime">{p.ime || '—'}</td>
                    <td data-l="Email">{p.email}</td>
                    <td data-l="Uloga">{NAZIV_ULOGE[p.uloga]}</td>
                    <td data-l="Poslato">{new Date(p.kreirano).toLocaleDateString('sr-RS')}</td>
                    <td className="desno"><button className="dugme malo opasno" onClick={() => setBrisanje(p)}>Poništi</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

      {nova && (
        <Prozor naslov="Pozovi korisnika" potvrdaTekst="Sačuvaj pozivnicu" zauzet={zauzet} onZatvori={() => setNova(null)} onPotvrdi={posaljiPozivnicu}>
          <Polje oznaka="Ime i prezime" value={nova.ime} onChange={(e) => setNova({ ...nova, ime: e.target.value })} />
          <Polje oznaka="Email" type="email" value={nova.email} onChange={(e) => setNova({ ...nova, email: e.target.value })} />
          <Polje oznaka="Uloga" value={nova.uloga} onChange={(e) => setNova({ ...nova, uloga: e.target.value })}>
            <option value="vlasnik">Vlasnik</option>
            <option value="osoblje">Osoblje</option>
            <option value="admin">Agencija (admin)</option>
          </Polje>
          <p className="sitno">
            Pošaljite korisniku link za registraciju{link ? <>: <b className="kod">{link}</b></> : ''}.
            Kada se registruje sa ovim emailom, automatski ulazi u vašu agenciju sa izabranom ulogom.
          </p>
          <Poruka>{grProzor}</Poruka>
        </Prozor>
      )}

      {izmena && (
        <Prozor naslov="Izmena korisnika" zauzet={zauzet} onZatvori={() => setIzmena(null)} onPotvrdi={sacuvajIzmenu} potvrdaTekst="Sačuvaj">
          <p className="sitno">{izmena.email}</p>
          <Polje oznaka="Ime i prezime" value={izmena.ime} onChange={(e) => setIzmena({ ...izmena, ime: e.target.value })} />
          <Polje oznaka="Telefon" value={izmena.telefon || ''} onChange={(e) => setIzmena({ ...izmena, telefon: e.target.value })} />
          <Polje oznaka="Uloga" value={izmena.uloga} onChange={(e) => setIzmena({ ...izmena, uloga: e.target.value })}>
            <option value="vlasnik">Vlasnik</option>
            <option value="osoblje">Osoblje</option>
            <option value="admin">Agencija (admin)</option>
          </Polje>
          <label className="stiklir">
            <input type="checkbox" checked={izmena.aktivan} onChange={(e) => setIzmena({ ...izmena, aktivan: e.target.checked })} />
            Nalog je aktivan (isključen korisnik ne može da uđe u aplikaciju)
          </label>
          <Poruka>{grProzor}</Poruka>
        </Prozor>
      )}

      {brisanje && (
        <Prozor naslov="Poništi pozivnicu" potvrdaTekst="Poništi" zauzet={zauzet} onZatvori={() => setBrisanje(null)} onPotvrdi={obrisiPozivnicu}>
          <p>Poništiti pozivnicu za <b>{brisanje.email}</b>?</p>
        </Prozor>
      )}
    </div>
  )
}
