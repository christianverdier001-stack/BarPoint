import './installer.js' // en premier : il doit attraper l'événement d'installation même s'il arrive avant l'affichage
import './clavier.js' // le clavier du téléphone ne doit pas pousser ni décaler l'app
import './lancement.js' // l'écran de lancement (logo qui pulse) : son minuteur démarre tout de suite
import { createRoot } from 'react-dom/client'
import '@fontsource/inter/latin-400.css'
import '@fontsource/inter/latin-600.css'
import '@fontsource/inter/latin-700.css'
import '@fontsource/inter/latin-500.css'
import './index.css'
import App from './App.jsx'
import { StoreProvider } from './store.jsx'
import { surveiller } from './miseAJour.js'

createRoot(document.getElementById('root')).render(
  <StoreProvider>
    <App />
  </StoreProvider>,
)

if (import.meta.env.PROD) surveiller() // prévient quand une nouvelle version est en ligne

// Installable et utilisable sans réseau : seulement quand l'app est servie en HTTPS (ou localhost), jamais depuis un fichier
if (import.meta.env.PROD && 'serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => { /* sans service worker, l'app marche quand même en ligne */ }) })
}
