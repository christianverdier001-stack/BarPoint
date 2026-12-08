import { useState } from 'react'
import { useStore } from '../store.jsx'
import { Bouton, Feuille } from './ui.jsx'
import Motif from './Motif.jsx'
import { servicesDe } from '../domaine/outils.js'
import { fcfa, nombre, heureMaintenant } from '../utils'

const num = (t) => parseInt(String(t).replace(/\D/g, ''), 10) || 0

// « Changer d'équipe » : l'équipe qui part compte le tiroir. La journée continue, l'équipe suivante repart du montant compté.
// Un bar sans équipes qui se relaient n'a jamais besoin de ce bouton.
export function ReleveSheet({ onFermer }) {
  const { etat, calc, dispatch } = useStore()
  const [v, setV] = useState('')
  const [equipe, setEquipe] = useState('')
  const saisi = v !== ''
  const attendu = calc.caisse.attendu
  const ecart = num(v) - attendu
  const services = servicesDe(etat).filter((s) => !s.annulee)
  const part = calc.totalVendu - (services.at(-1)?.vendu || 0)
  return (
    <Feuille titre="Changement d’équipe" onFermer={onFermer}>
      <p className="mb-3 text-lg text-white/70">L’équipe qui part compte le tiroir. La journée continue : l’équipe qui arrive repart du montant compté, et un écart éventuel reste pour l’équipe qui part.</p>
      <div className="mb-3 rounded-xl border border-white/10 bg-white/5 p-3 text-lg">
        <div className="flex justify-between gap-2"><span className="text-white/70">Encaissé par cette équipe</span><span className="chiffres font-semibold">{fcfa(part)}</span></div>
        <div className="flex justify-between gap-2"><span className="text-white/70">Dans le tiroir normalement</span><span className="chiffres font-semibold">{fcfa(attendu)}</span></div>
      </div>
      <label htmlFor="releve-compte" className="mb-1 block text-lg font-semibold text-white/75">Combien tu comptes dans le tiroir ?</label>
      <div className="flex items-center gap-2 rounded-xl border-2 border-white/15 bg-white/5 pr-4 focus-within:border-braise">
        <input id="releve-compte" autoFocus inputMode="numeric" autoComplete="off" value={num(v) ? nombre(num(v)) : ''} onChange={(e) => setV(e.target.value)} placeholder="0" className="h-12 min-w-0 flex-1 bg-transparent px-3 text-xl font-bold text-white placeholder:text-white/30 focus:outline-none" />
        <span className="text-lg font-bold text-white/60">FCFA</span>
      </div>
      {saisi && (
        <div className={`mt-3 rounded-xl p-3 text-lg font-semibold ${ecart === 0 ? 'bg-argent/12 text-argent' : ecart < 0 ? 'bg-alerte/15 text-[#ff7b7b]' : 'bg-braise/12 text-braise'}`} data-testid="releve-ecart">
          {ecart === 0 ? '✓ Le compte est bon' : ecart < 0 ? `Il manque ${fcfa(-ecart)}` : `Il y a ${fcfa(ecart)} de plus`}
        </div>
      )}
      <label htmlFor="releve-equipe" className="mb-1 mt-3 block text-lg font-semibold text-white/75">Qui arrive ? (facultatif)</label>
      <input id="releve-equipe" value={equipe} maxLength={30} onChange={(e) => setEquipe(e.target.value)} placeholder="Ex : l’équipe de nuit" autoComplete="off" className="h-12 w-full rounded-xl border-2 border-white/15 bg-white/5 px-3 text-xl font-bold text-white placeholder:text-white/30" />
      <Bouton brille={saisi} className={`mt-4 ${saisi ? '' : '!bg-none !bg-white/10 !text-white/45 !shadow-none'}`} onClick={() => {
        if (!saisi) return dispatch({ type: 'TOAST', texte: 'Compte le tiroir et écris le total.', ton: 'erreur' })
        dispatch({ type: 'RELEVE', compte: num(v), equipe, heure: heureMaintenant() })
        onFermer()
      }}>CHANGER D’ÉQUIPE</Bouton>
      <Bouton variante="fantome" className="mt-2" onClick={onFermer}>Annuler</Bouton>
    </Feuille>
  )
}

// La liste des changements d'équipe de la journée (rien du tout tant qu'il n'y en a pas eu)
export function ListeReleves() {
  const { etat, dispatch } = useStore()
  const [annuler, setAnnuler] = useState(false)
  const services = servicesDe(etat)
  if (!services.length) return null
  const dernier = [...services].reverse().find((s) => !s.annulee)
  return (
    <div className="mt-5" data-testid="liste-releves">
      <h2 className="mb-2 text-2xl font-bold tracking-tight">Changements d’équipe</h2>
      <div className="carte divide-y divide-white/10 px-4 py-1">
        {services.map((s) => (
          <div key={s.id} className={`py-2 ${s.annulee ? 'opacity-50' : ''}`}>
            <div className={`flex items-center justify-between gap-2 text-xl font-semibold ${s.annulee ? 'line-through' : ''}`}>
              <span className="min-w-0 truncate">{s.heure} · {s.de || 'Équipe qui part'} → {s.a || 'Équipe qui arrive'}</span>
              <span className="chiffres shrink-0">{fcfa(s.compte)}</span>
            </div>
            <div className="text-base text-white/65">
              {s.annulee ? `Annulé : ${s.annulee.motif}` : `A encaissé ${fcfa(s.part)} · ${s.ecart === 0 ? 'tiroir juste' : s.ecart < 0 ? `il manque ${fcfa(-s.ecart)}` : `${fcfa(s.ecart)} de plus`}`}
            </div>
          </div>
        ))}
      </div>
      {dernier && !etat.cloture && <button onClick={() => setAnnuler(true)} className="mt-1 min-h-11 text-lg font-semibold text-braise">Annuler le dernier changement</button>}
      {annuler && (
        <Motif
          titre="Annuler le dernier changement d’équipe ?"
          intro={<p className="text-lg text-white/70">Il reste écrit, barré, avec la raison. Le tiroir redevient comme avant ce changement.</p>}
          choix={['Erreur de saisie', 'Mauvais montant', 'Doublon']}
          bouton="Oui, annuler"
          onConfirmer={(motif) => { dispatch({ type: 'RELEVE_ANNULER', motif, heure: heureMaintenant() }); setAnnuler(false) }}
          onFermer={() => setAnnuler(false)}
        />
      )}
    </div>
  )
}
