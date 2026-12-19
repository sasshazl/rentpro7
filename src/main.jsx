import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter, MemoryRouter } from 'react-router-dom'
import './index.css'
import App from './App.jsx'

// Na sajtu i kad se fajl otvori direktno koristimo adresu (#/korisnici).
// U pregledu (npr. unutar Claude aplikacije) adresa ne postoji, pa ekrani rade iz memorije.
const imaAdresu = ['http:', 'https:', 'file:'].includes(window.location.protocol)
const Router = imaAdresu ? HashRouter : MemoryRouter

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Router>
      <App />
    </Router>
  </StrictMode>
)
