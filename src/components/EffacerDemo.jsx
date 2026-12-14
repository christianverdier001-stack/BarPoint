import { useState } from 'react'
import { useStore } from '../store.jsx'
import { Bouton, Feuille } from './ui.jsx'

// Démo seulement : effacer tout ce qui a été fait dans la démo, sur ce téléphone, pour partir sur son vrai bar.
// Après l'effacement on retombe sur la page d'accueil, avec « Créer mon bar » en premier.
export default function EffacerDemo({ className = '' }) {
  const { dispatch } = useStore()
  const [ouvert, setOuvert] = useState(false)
  return (
    <>
      <Bouton variante="fantome" className={`text-[#ff7b7b] ${className}`} onClick={() => setOuvert(true)}>Effacer la démo de ce téléphone</Bouton>
      {ouvert && (
        <Feuille titre="Effacer la démo ?" onFermer={() => setOuvert(false)}>
          <p className="text-lg text-white/75">Tout ce que tu as fait dans la démo (prises, dépenses, changements) est effacé de ce téléphone. Il ne reste rien de la démo, tu pars sur ta page d'accueil pour créer ton vrai bar et y mettre tes données.</p>
          <p className="mt-2 text-lg text-white/55">Aucun vrai bar n'est touché.</p>
          <Bouton variante="alerte" className="mt-3" onClick={() => { dispatch({ type: 'EFFACER_DEMO' }); setOuvert(false) }}>Oui, tout effacer</Bouton>
          <Bouton variante="fantome" className="mt-2" onClick={() => setOuvert(false)}>Non, garder</Bouton>
        </Feuille>
      )}
    </>
  )
}
