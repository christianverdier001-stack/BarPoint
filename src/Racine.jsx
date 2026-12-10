// La racine de l'application : le fondateur ouvre la console d'administration, tout le monde ouvre l'app d'un bar.
// La console est chargée à part (lazy) : un bar ne télécharge jamais son code.
import { lazy, Suspense } from 'react'
import App from './App.jsx'
import { StoreProvider } from './store.jsx'
import { useFondateur } from './admin/useFondateur.js'

const Administration = lazy(() => import('./admin/Administration.jsx'))

export default function Racine() {
  const fondateur = useFondateur()
  if (fondateur) return <Suspense fallback={<div className="fixed inset-0 bg-fond" />}><Administration /></Suspense>
  return (
    <StoreProvider>
      <App />
    </StoreProvider>
  )
}
