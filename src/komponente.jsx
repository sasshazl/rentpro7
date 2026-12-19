import { useEffect } from 'react'

// Svaki prozor ima ❌ (zatvori) i ✅ (potvrdi)
export function Prozor({ naslov, onZatvori, onPotvrdi, potvrdaTekst = 'Potvrdi', zauzet, children }) {
  useEffect(() => {
    const k = (e) => e.key === 'Escape' && onZatvori()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onZatvori])
  return (
    <div className="pozadina" onMouseDown={(e) => e.target === e.currentTarget && onZatvori()}>
      <div className="prozor" role="dialog" aria-label={naslov}>
        <div className="prozor-glava">
          <h3>{naslov}</h3>
          <button className="ikona" title="Zatvori" onClick={onZatvori}>❌</button>
        </div>
        <div className="prozor-telo">{children}</div>
        <div className="prozor-noga">
          <button className="dugme sporedno" onClick={onZatvori}>❌ Otkaži</button>
          <button className="dugme" disabled={zauzet} onClick={onPotvrdi}>✅ {zauzet ? 'Čuvam…' : potvrdaTekst}</button>
        </div>
      </div>
    </div>
  )
}

export function Polje({ oznaka, ...p }) {
  return (
    <label className="polje">
      <span>{oznaka}</span>
      {p.children ? <select {...p} /> : <input {...p} />}
    </label>
  )
}

export function Poruka({ tip = 'greska', children }) {
  if (!children) return null
  return <div className={'poruka ' + tip}>{children}</div>
}

export function Logo({ mali }) {
  return (
    <div className={'logo' + (mali ? ' mali' : '')}>
      <span className="logo-znak">R7</span>
      <span className="logo-tekst">RENT PRO <b>7</b></span>
    </div>
  )
}
