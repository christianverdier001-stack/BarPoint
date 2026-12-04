import { useState } from 'react'
import { useStore } from '../store.jsx'
import { Feuille, Bouton } from './ui.jsx'

export default function AjoutServeur({ onFermer, titre = 'Ajouter un serveur' }) {
  const { dispatch } = useStore()
  const [nom, setNom] = useState('')
  const [role, setRole] = useState('serveur')
  const ok = nom.trim().length > 0
  return (
    <Feuille titre={titre} onFermer={onFermer}>
      <label htmlFor="nom-serveur" className="mb-1 block text-lg font-semibold text-white/70">Son prénom</label>
      <input
        id="nom-serveur"
        value={nom}
        onChange={(e) => setNom(e.target.value)}
        placeholder="Ex : Fatou"
        autoComplete="off"
        className="mb-3 h-11 w-full rounded-2xl border-2 border-white/15 bg-white/5 px-4 font-bold text-white placeholder:text-white/35"
      />
      <div className="mb-4 grid grid-cols-2 gap-2">
        {[['serveur', 'Serveur'], ['serveuse', 'Serveuse']].map(([id, label]) => (
          <button
            key={id}
            onClick={() => setRole(id)}
            aria-pressed={role === id}
            className={`min-h-11 rounded-2xl border-2 text-xl font-bold transition active:scale-95 ${role === id ? 'border-braise bg-braise/15' : 'border-white/10 bg-white/5'}`}
          >
            {label}
          </button>
        ))}
      </div>
      <Bouton
        brille={ok}
        className={ok ? '' : '!bg-none !bg-white/10 !text-white/45 !shadow-none'}
        onClick={() => {
          if (!ok) return dispatch({ type: 'TOAST', texte: 'Écris son prénom.', ton: 'erreur' })
          dispatch({ type: 'AJOUTER_SERVEUR', nom: nom.trim(), role })
          onFermer()
        }}
      >
        Ajouter
      </Bouton>
      <Bouton variante="fantome" className="mt-2" onClick={onFermer}>Annuler</Bouton>
    </Feuille>
  )
}
