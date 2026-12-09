import { useState } from 'react'
import { useStore } from '../store.jsx'
import { Bouton, Feuille } from './ui.jsx'
import { fcfa, nombre, heureMaintenant } from '../utils'

export const num = (t) => parseInt(String(t).replace(/\D/g, ''), 10) || 0

export function Montant({ id, label, valeur, set, autoFocus }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-lg font-semibold text-white/75">{label}</label>
      <div className="flex items-center gap-2 rounded-xl border-2 border-white/15 bg-white/5 pr-4 focus-within:border-braise">
        <input id={id} autoFocus={autoFocus} inputMode="numeric" autoComplete="off" value={num(valeur) ? nombre(num(valeur)) : ''} onChange={(e) => set(e.target.value)} placeholder="0" className="h-12 min-w-0 flex-1 bg-transparent px-3 text-[22px] font-bold text-white placeholder:text-white/30 focus:outline-none" />
        <span className="text-lg font-bold text-white/60">FCFA</span>
      </div>
    </div>
  )
}

// Ce qui s'est passé à la clôture d'une caisse : « compté 25 000, il manquait 500 »
export const texteEcart = (cl) => (cl.ecart === 0 ? '✓ Le compte était bon' : cl.ecart < 0 ? `Il manquait ${fcfa(-cl.ecart)} (l'app attendait ${fcfa(cl.attendu)})` : `Il y avait ${fcfa(cl.ecart)} de plus (l'app attendait ${fcfa(cl.attendu)})`)
export const tonEcart = (cl) => (cl.ecart === 0 ? 'text-argent' : cl.ecart < 0 ? 'text-[#ff7b7b]' : 'text-braise')

// Le caissier a clôturé : sa caisse est figée
export function BandeauCloture({ cloture, promoteur = false }) {
  return (
    <div data-testid="caisse-cloturee" className={`mt-3 rounded-2xl border p-3 ${cloture.ecart === 0 ? 'border-argent/40 bg-argent/10' : cloture.ecart < 0 ? 'border-alerte/50 bg-alerte/10' : 'border-braise/40 bg-braise/10'}`}>
      <div className="text-xl font-bold">✓ Caisse clôturée à {cloture.heure}</div>
      <div className="text-lg text-white/80">Compté : {fcfa(cloture.compte)}</div>
      <div className={`text-lg font-semibold ${tonEcart(cloture)}`}>{texteEcart(cloture)}</div>
      <p className="mt-1 text-base text-white/60">
        {promoteur ? 'Plus rien ne peut être encaissé sur ses serveurs tant que tu ne la rouvres pas.' : 'Plus rien ne peut être encaissé sur tes serveurs. Pour la rouvrir, demande au promoteur.'}
      </p>
    </div>
  )
}

// Le caissier compte sa caisse et la clôture
export function ClotureSheet({ onFermer }) {
  const { calc, dispatch } = useStore()
  const [v, setV] = useState('')
  const saisi = v !== ''
  const ecart = num(v) - calc.caisse.attendu
  return (
    <Feuille titre="Clôturer ma caisse" onFermer={onFermer}>
      <p className="mb-3 text-lg text-white/70">Compte tous les billets et les pièces de ta caisse, puis écris le total. Une fois clôturée, plus rien ne peut être encaissé sur tes serveurs. Seul le promoteur peut la rouvrir.</p>
      <Montant id="cloture-compte" label="Combien tu comptes ?" valeur={v} set={setV} autoFocus />
      {saisi && (
        <div className={`mt-3 rounded-xl p-3 text-lg font-semibold ${ecart === 0 ? 'bg-argent/12 text-argent' : ecart < 0 ? 'bg-alerte/15 text-[#ff7b7b]' : 'bg-braise/12 text-braise'}`}>
          <div className="text-white/70">L'app attendait : {fcfa(calc.caisse.attendu)}</div>
          {ecart === 0 ? '✓ Le compte est bon' : ecart < 0 ? `Il manque ${fcfa(-ecart)}` : `Il y a ${fcfa(ecart)} de plus`}
        </div>
      )}
      {calc.nbOuvertes > 0 && (
        <div className="mt-3 rounded-2xl border border-alerte/40 bg-alerte/15 p-3 text-lg font-bold">
          ⚠ {calc.nbOuvertes} commande{calc.nbOuvertes > 1 ? 's' : ''} pas encore payée{calc.nbOuvertes > 1 ? 's' : ''} : {fcfa(calc.totalAEncaisser)}
          <div className="mt-1 text-base font-semibold text-white/75">Après la clôture, elles ne pourront plus être encaissées.</div>
        </div>
      )}
      <Bouton brille={saisi} className={`mt-4 ${saisi ? '' : '!bg-none !bg-white/10 !text-white/45 !shadow-none'}`} onClick={() => {
        if (!saisi) return dispatch({ type: 'TOAST', texte: 'Écris ce que tu as compté.', ton: 'erreur' })
        dispatch({ type: 'CAISSE_CLOTURER', compte: num(v), heure: heureMaintenant() })
        onFermer()
      }}>Clôturer ma caisse</Bouton>
      <Bouton variante="fantome" className="mt-2" onClick={onFermer}>Annuler</Bouton>
    </Feuille>
  )
}
