import { useState } from 'react'
import { useStore, useDroits } from '../store.jsx'
import { useCaissiers } from '../caissiers.js'
import { Feuille, Bouton } from './ui.jsx'
import { POSTES } from '../domaine/index.js'

export default function AjoutServeur({ onFermer, titre = 'Ajouter un serveur', tous = false }) {
  const { dispatch } = useStore()
  const { restreint, monId, prenom, libelle } = useDroits()
  const caissiers = useCaissiers() // plusieurs caissiers : le promoteur dit à quel caissier ce serveur remet son argent
  const [caissier, setCaissier] = useState('')
  const [nom, setNom] = useState('')
  const [role, setRole] = useState('serveur')
  const [poste, setPoste] = useState('')
  const vend = role === 'serveur' || role === 'serveuse'
  const choixCaissier = caissiers.length > 0 && vend // seuls ceux qui prennent des commandes ont un caissier
  const ok = nom.trim().length > 0 && (role !== 'autre' || poste.trim().length > 0) && (!choixCaissier || !!caissier)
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
      {tous && <div className="mb-1 text-lg font-semibold text-white/70">Son poste</div>}
      <div className={`mb-4 grid gap-2 ${tous ? 'grid-cols-2' : 'grid-cols-2'}`}>
        {(tous ? POSTES : POSTES.slice(0, 2)).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setRole(id)}
            aria-pressed={role === id}
            className={`min-h-11 rounded-2xl border-2 px-1 text-xl font-bold transition active:scale-95 ${role === id ? 'border-braise bg-braise/15' : 'border-white/10 bg-white/5'}`}
          >
            {label}
          </button>
        ))}
      </div>
      {role === 'autre' && (
        <>
          <label htmlFor="poste-libre" className="mb-1 block text-lg font-semibold text-white/70">Son poste (écris-le)</label>
          <input
            id="poste-libre"
            value={poste}
            onChange={(e) => setPoste(e.target.value)}
            maxLength={30}
            placeholder="Ex : Barman, Livreur, Comptable"
            autoComplete="off"
            className="mb-4 h-11 w-full rounded-2xl border-2 border-white/15 bg-white/5 px-4 font-bold text-white placeholder:text-white/35"
          />
        </>
      )}
      {choixCaissier && (
        <>
          <label htmlFor="caissier-serveur" className="mb-1 block text-lg font-semibold text-white/70">Son caissier</label>
          <select id="caissier-serveur" value={caissier} onChange={(e) => setCaissier(e.target.value)} className="mb-4 h-12 w-full rounded-2xl border-2 border-white/15 bg-[#1e1e1e] px-3 text-xl font-bold text-white">
            <option value="">Choisis un caissier</option>
            {caissiers.map((c) => <option key={c.id} value={c.id}>{c.etiquette}</option>)}
          </select>
        </>
      )}
      <Bouton
        brille={ok}
        className={ok ? '' : '!bg-none !bg-white/10 !text-white/45 !shadow-none'}
        onClick={() => {
          if (!ok) return dispatch({ type: 'TOAST', texte: choixCaissier && !caissier && nom.trim() ? 'Choisis son caissier.' : 'Écris son prénom.', ton: 'erreur' })
          if (role === 'autre' && !poste.trim()) return dispatch({ type: 'TOAST', texte: 'Écris son poste.', ton: 'erreur' })
          // un caissier « restreint » qui ajoute un serveur : le serveur est pour sa propre caisse
          const choisi = caissiers.find((c) => c.id === caissier)
          const moi = restreint && vend ? { caissier: monId, caissierNom: [libelle, prenom].filter(Boolean).join(' · ') } : {}
          dispatch({ type: 'AJOUTER_SERVEUR', nom: nom.trim(), role, poste: poste.trim(), ...(choixCaissier && choisi ? { caissier: choisi.id, caissierNom: choisi.etiquette } : moi) })
          onFermer()
        }}
      >
        Ajouter
      </Bouton>
      <Bouton variante="fantome" className="mt-2" onClick={onFermer}>Annuler</Bouton>
    </Feuille>
  )
}
