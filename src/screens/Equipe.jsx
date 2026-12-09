import { useState } from 'react'
import { useStore } from '../store.jsx'
import { useCaissiers } from '../caissiers.js'
import AjoutServeur from '../components/AjoutServeur.jsx'
import { Titre, Bouton, Puce, Fleche } from '../components/ui.jsx'
import { fcfa } from '../utils'
import { libellePoste } from '../domaine/index.js'

export default function Equipe({ allerA }) {
  const { calc, dispatch } = useStore()
  const caissiers = useCaissiers() // vide tant que le bar n'a pas de caissier « avec sa propre caisse »
  const [ajout, setAjout] = useState(false)
  const [q, setQ] = useState('')
  const norm = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const liste = calc.lignesVente.filter((s) => !q.trim() || norm(s.nom).includes(norm(q.trim())))
  const enService = calc.lignesVente.filter((l) => !l.fin).length

  return (
    <div className="flex-1 overflow-y-auto px-4 pb-6 pt-1 sans-barre">
      <Titre eyebrow="Ton équipe" sous="Touche un serveur pour voir ce qu'il a pris, recevoir son argent ou terminer son service.">Équipe</Titre>

      <div className="cascade mb-4 grid grid-cols-3 gap-2 text-center">
        {[
          ['En service', `${enService} / ${calc.lignesVente.length}`, ''],
          ['À récupérer', fcfa(calc.especesARecevoir), calc.especesARecevoir > 0 ? 'text-braise' : 'text-argent'],
          ['Chez les clients', fcfa(calc.totalAEncaisser), calc.totalAEncaisser > 0 ? 'text-braise' : ''],
        ].map(([l, v, t]) => (
          <div key={l} className="carte !rounded-2xl p-3">
            <div className="text-base text-white/60">{l}</div>
            <div className={`chiffres mt-0.5 text-xl font-bold leading-tight ${t}`}>{v}</div>
          </div>
        ))}
      </div>

      {calc.lignesVente.length > 5 && (
        <div className="mb-3 flex items-center gap-2 rounded-xl border-2 border-white/10 bg-white/5 pl-3 focus-within:border-braise">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="shrink-0 text-white/50" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
          <input id="recherche-equipe" aria-label="Chercher un serveur" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Chercher un serveur" autoComplete="off" className="h-11 min-w-0 flex-1 bg-transparent pr-3 text-xl text-white placeholder:text-white/35 focus:outline-none" />
        </div>
      )}
      <div className="cascade flex flex-col gap-3 grille-pc">
        {liste.map((s) => {
          const aPaye = s.doit <= 0
          const choix = (
            <div className={`flex items-center gap-2 rounded-b-2xl border-t border-white/10 bg-white/[0.04] px-3 py-2 ${s.caissier ? '' : 'ring-1 ring-braise/50'}`}>
              <label htmlFor={`caissier-${s.id}`} className="shrink-0 text-base font-semibold text-white/60">Caissier</label>
              <select
                id={`caissier-${s.id}`}
                aria-label={`Caissier de ${s.nom}`}
                value={s.caissier || ''}
                onChange={(e) => { const c = caissiers.find((x) => x.id === e.target.value); dispatch({ type: 'AFFECTER_CAISSIER', id: s.id, caissier: c?.id || '', caissierNom: c?.etiquette || '' }) }}
                className="h-10 min-w-0 flex-1 rounded-xl border border-white/15 bg-[#1e1e1e] px-2 text-lg font-semibold text-white"
              >
                <option value="">{s.caissier ? 'Aucun caissier' : 'À attribuer à un caissier'}</option>
                {caissiers.map((c) => <option key={c.id} value={c.id}>{c.etiquette}</option>)}
                {s.caissier && !caissiers.some((c) => c.id === s.caissier) && <option value={s.caissier}>{s.caissierNom || 'Caissier'}</option>}
              </select>
            </div>
          )
          const carte = (
            <button key={s.id} onClick={() => allerA('serveur', s.id)} className={`carte cliquable group bord p-3 pl-4 text-left ${caissiers.length ? '!rounded-b-none' : ''}`} style={{ "--bord": s.fin ? "rgba(255,255,255,.3)" : aPaye ? "#22c55e" : "#ff7a00" }}>
              <div className="flex items-center gap-3">
                <div className="btn-braise flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-xl font-bold shadow-[0_0_0_3px_rgba(255,122,0,0.18)]">{s.nom[0]}</div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xl font-bold leading-tight">{s.nom}</div>
                  <div className="text-base text-white/60">{libellePoste(s.role, s.poste).toLowerCase()}</div>
                </div>
                <Puce ton={s.fin ? 'neutre' : aPaye ? 'argent' : 'braise'}>{s.fin ? 'Terminé' : aPaye ? 'À jour' : 'À récupérer'}</Puce>
                <Fleche />
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                {[
                  ['Encaissé', fcfa(s.vendu), ''],
                  ['À remettre', fcfa(Math.max(0, s.doit)), s.doit > 0 ? 'text-braise' : 'text-argent'],
                  ['Chez les clients', fcfa(s.aEncaisser), s.aEncaisser > 0 ? 'text-braise' : ''],
                ].map(([l, v, t]) => (
                  <div key={l} className="rounded-xl bg-black/30 p-2 ring-1 ring-white/5">
                    <div className="text-sm text-white/55">{l}</div>
                    <div className={`chiffres text-lg font-bold ${t}`}>{v}</div>
                  </div>
                ))}
              </div>
            </button>
          )
          // Plusieurs caissiers : sous chaque serveur, le caissier à qui il remet son argent
          return caissiers.length === 0 ? carte : <div key={s.id} className="flex flex-col">{carte}{choix}</div>
        })}
      </div>

      {calc.lignesVente.length === 0 && <p className="carte p-4 text-xl text-white/65">Aucun serveur pour le moment. Ajoute ceux qui travaillent en ce moment : leur prénom suffit.</p>}
      <Bouton variante="neutre" className="mt-4 !border-braise/60 text-braise" onClick={() => setAjout(true)}>+ Ajouter un serveur</Bouton>
      {ajout && <AjoutServeur onFermer={() => setAjout(false)} />}
    </div>
  )
}
