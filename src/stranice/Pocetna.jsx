import { useAuth } from '../App'
import { NAZIV_ULOGE } from '../supabase'

// Faza 1: dobrodošlica po ulozi. Moduli (apartmani, rezervacije, smene, izveštaji)
// dolaze u sledećim fazama i biće prikazani ovde.
export default function Pocetna() {
  const { profil, agencija } = useAuth()
  const moduli = {
    admin: ['Apartmani', 'Rezervacije', 'Smene i čišćenje', 'Izveštaji vlasnicima'],
    vlasnik: ['Moji apartmani', 'Moje rezervacije', 'Izveštaji i isplate', 'eTurista'],
    osoblje: ['Moje smene', 'Lista čišćenja'],
  }[profil.uloga]

  return (
    <div className="strana">
      <h1>Dobro došli{profil.ime ? ', ' + profil.ime.split(' ')[0] : ''}</h1>
      <p className="podnaslov">{agencija?.naziv} · {NAZIV_ULOGE[profil.uloga]}</p>
      <div className="mreza">
        {moduli.map((m) => (
          <div key={m} className="kartica modul">
            <b>{m}</b>
            <span className="oznaka-uskoro">uskoro</span>
          </div>
        ))}
      </div>
    </div>
  )
}
