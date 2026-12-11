import { useState } from 'react'
import { useStore, useDroits } from '../store.jsx'
import { useCaissiers } from '../caissiers.js'
import { Feuille, Bouton } from './ui.jsx'
import { POSTES, nouvelId } from '../domaine/index.js'
import { Montant, Choix, entierDe } from './ChampMontant.jsx'

export default function AjoutServeur({ onFermer, titre = 'Ajouter un serveur', tous = false }) {
  const { dispatch } = useStore()
  const { restreint, monId, prenom, libelle, peut } = useDroits()
  const caissiers = useCaissiers() // plusieurs caissiers : le promoteur dit à quel caissier ce serveur remet son argent
  const [caissier, setCaissier] = useState('')
  const [attribuer, setAttribuer] = useState(false) // petit bar : pas besoin d'attribuer le serveur à un caissier (case décochée)
  const [salaire, setSalaire] = useState('')
  const [periode, setPeriode] = useState('mois')
  const avecSalaire = peut('personnel') // le salaire est un droit à part : un gérant sans ce droit ne le voit pas
  const [nom, setNom] = useState('')
  const [role, setRole] = useState('serveur')
  const [poste, setPoste] = useState('')
  const vend = role === 'serveur' || role === 'serveuse'
  const choixCaissier = caissiers.length > 0 && vend // seuls ceux qui prennent des commandes ont un caissier
  const ok = nom.trim().length > 0 && (role !== 'autre' || poste.trim().length > 0) && (!choixCaissier || !attribuer || !!caissier)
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
      {/* Les deux postes qui prennent des commandes sont en gros boutons ; tous les autres postes sont dans un menu déroulant */}
      <div className={`grid grid-cols-2 gap-2 ${tous ? 'mb-2' : 'mb-4'}`}>
        {POSTES.slice(0, 2).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setRole(id)}
            aria-pressed={role === id}
            className={`min-h-11 rounded-2xl border-2 px-1 text-xl font-bold transition active:scale-95 ${role === id ? 'border-braise bg-braise/15' : 'border-white/10 bg-white/5'}`}
          >
            {label}
          </button>
        ))}
      </div>
      {tous && (
        <select
          aria-label="Autre poste"
          value={POSTES.slice(2).some(([id]) => id === role) ? role : ''}
          onChange={(e) => e.target.value && setRole(e.target.value)}
          className={`mb-4 h-12 w-full rounded-2xl border-2 px-3 text-xl font-bold text-white ${POSTES.slice(2).some(([id]) => id === role) ? 'border-braise bg-braise/15' : 'border-white/10 bg-[#1e1e1e]'}`}
        >
          <option value="">Un autre poste (caissier, vigile, cuisinier…)</option>
          {POSTES.slice(2).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      )}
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
      {avecSalaire && (
        <div className="mb-4">
          <Montant id="salaire-serveur" label="Son salaire (facultatif)" valeur={salaire} set={setSalaire} />
          {entierDe(salaire) > 0 && (
            <div className="mt-2">
              <div className="mb-1 text-lg font-semibold text-white/75">C'est pour :</div>
              <Choix options={[['mois', 'Un mois entier'], ['soir', 'Chaque jour travaillé']]} valeur={periode} set={setPeriode} />
            </div>
          )}
          {!entierDe(salaire) && <p className="mt-1 text-base text-white/50">Tu peux le fixer plus tard, dans Personnel.</p>}
        </div>
      )}
      {choixCaissier && (
        <div className="mb-4 rounded-2xl border border-white/10 bg-white/[0.04] p-3">
          <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3">
            <span className="text-xl font-bold">Attribuer à un caissier</span>
            <input type="checkbox" role="switch" checked={attribuer} onChange={(e) => setAttribuer(e.target.checked)} className="h-6 w-6 shrink-0 accent-[#ff7a00]" aria-label="Attribuer à un caissier" />
          </label>
          {!attribuer && <p className="mt-1 text-base text-white/55">Pas obligatoire. Sans caissier, ce serveur remet son argent au gérant.</p>}
          {attribuer && (
            <div className="mt-2 border-t border-white/10 pt-2">
              <label htmlFor="caissier-serveur" className="mb-1 block text-lg font-semibold text-white/70">Son caissier</label>
              <select id="caissier-serveur" value={caissier} onChange={(e) => setCaissier(e.target.value)} className="h-12 w-full rounded-2xl border-2 border-white/15 bg-[#1e1e1e] px-3 text-xl font-bold text-white">
                <option value="">Choisis un caissier</option>
                {caissiers.map((c) => <option key={c.id} value={c.id}>{c.etiquette}</option>)}
              </select>
            </div>
          )}
        </div>
      )}
      <Bouton
        brille={ok}
        className={ok ? '' : '!bg-none !bg-white/10 !text-white/45 !shadow-none'}
        onClick={() => {
          if (!ok) return dispatch({ type: 'TOAST', texte: choixCaissier && attribuer && !caissier && nom.trim() ? 'Choisis son caissier.' : 'Écris son prénom.', ton: 'erreur' })
          if (role === 'autre' && !poste.trim()) return dispatch({ type: 'TOAST', texte: 'Écris son poste.', ton: 'erreur' })
          // un caissier « restreint » qui ajoute un serveur : le serveur est pour sa propre caisse
          const choisi = attribuer ? caissiers.find((c) => c.id === caissier) : null
          const moi = restreint && vend ? { caissier: monId, caissierNom: [libelle, prenom].filter(Boolean).join(' · ') } : {}
          // Le serveur reçoit pour identifiant l'opId de son geste : on le fixe ici pour pouvoir noter son salaire tout de suite après (deux gestes, dans l'ordre)
          const ajout = { type: 'AJOUTER_SERVEUR', opId: nouvelId(), le: Date.now(), nom: nom.trim(), role, poste: poste.trim(), ...(choixCaissier && choisi ? { caissier: choisi.id, caissierNom: choisi.etiquette } : moi) }
          const fait = dispatch(ajout)
          if (fait !== false && avecSalaire && entierDe(salaire) > 0) dispatch({ type: 'SALAIRE', id: ajout.opId, montant: entierDe(salaire), periode })
          onFermer()
        }}
      >
        Ajouter
      </Bouton>
      <Bouton variante="fantome" className="mt-2" onClick={onFermer}>Annuler</Bouton>
    </Feuille>
  )
}
