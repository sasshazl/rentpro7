import { useEffect, useRef } from 'react'

// Uvodni ekran: linije koje se njišu, naslov i dugme „Kreni".
// Prikazuje se pri svakom pokretanju aplikacije.
export default function Uvod({ onKreni }) {
  const platno = useRef(null)

  useEffect(() => {
    const c = platno.current
    const g = c.getContext('2d')
    let w = 0, h = 0, dpr = 1, rad = 0
    const mirno = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

    function velicina() {
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      w = c.clientWidth; h = c.clientHeight
      c.width = w * dpr; c.height = h * dpr
      g.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    velicina()
    window.addEventListener('resize', velicina)

    const LINIJA = 26
    function crtaj(t) {
      g.clearRect(0, 0, w, h)
      const s = t / 1000
      for (let i = 0; i < LINIJA; i++) {
        const k = i / (LINIJA - 1)
        const osnova = h * (0.42 + k * 0.5)
        const amp = h * (0.05 + 0.07 * Math.sin(k * Math.PI))
        const zlatna = i % 6 === 0
        g.beginPath()
        for (let x = -10; x <= w + 10; x += 8) {
          const u = x / w
          const y = osnova
            + Math.sin(u * 5.2 + s * 0.55 + k * 2.4) * amp
            + Math.sin(u * 11.0 - s * 0.35 + k * 5.0) * amp * 0.28
          x === -10 ? g.moveTo(x, y) : g.lineTo(x, y)
        }
        g.strokeStyle = zlatna
          ? `rgba(217,164,65,${0.35 + 0.3 * Math.sin(k * Math.PI)})`
          : `rgba(150,205,198,${0.07 + 0.16 * Math.sin(k * Math.PI)})`
        g.lineWidth = zlatna ? 1.4 : 1
        g.stroke()
      }
      if (!mirno) rad = requestAnimationFrame(crtaj)
    }
    rad = requestAnimationFrame(crtaj)

    const taster = (e) => e.key === 'Enter' && onKreni()
    window.addEventListener('keydown', taster)
    return () => {
      cancelAnimationFrame(rad)
      window.removeEventListener('resize', velicina)
      window.removeEventListener('keydown', taster)
    }
  }, [onKreni])

  return (
    <div className="uvod">
      <canvas ref={platno} className="uvod-platno" />
      <div className="uvod-sadrzaj">
        <div className="uvod-znak">R7</div>
        <h1 className="uvod-naslov">RENT PRO <span>7</span></h1>
        <p className="uvod-podnaslov">Upravljanje apartmanima · rezervacije · čišćenje · izveštaji vlasnicima</p>
        <button className="uvod-dugme" onClick={onKreni} autoFocus>Kreni</button>
      </div>
      <div className="uvod-potpis">Zlatibor Property Management</div>
    </div>
  )
}
