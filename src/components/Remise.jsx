import { useState } from 'react'
import { useStore } from '../store.jsx'
import { Feuille, Bouton } from './ui.jsx'
import { fcfa, nombre, heureMaintenant } from '../utils'

// On compte l'argent devant le serveur, on tape la somme, l'app calcule l'écart.
export default function Remise({ serveurId, onFermer }) {
  const { calc, dispatch } = useStore()
  const s = calc.lignes.find((l) => l.id === serveurId)
  const [txt, setTxt] = useState('')
  const montant = parseInt(txt.replace(/\D/g, ''), 10) || 0
  const attendu = Math.max(0, s.doit)
  const diff = montant - attendu

  let resultat = <p className="text-lg text-white/60">Compte l'argent devant {s.il === 'Elle' ? 'elle' : 'lui'}, puis écris la somme.</p>
  if (montant > 0) {
    resultat =
      diff === 0 ? (
        <div className="rounded-xl border border-argent/40 bg-argent/15 p-3 text-xl font-bold text-argent">✓ Le compte est bon</div>
      ) : diff < 0 ? (
        <div className="rounded-xl border border-alerte/50 bg-alerte/15 p-3 text-xl font-bold text-[#ff7b7b]">
          Manque : {fcfa(-diff)}
          <div className="text-lg font-semibold text-white/75">Il lui restera {fcfa(-diff)} à remettre.</div>
        </div>
      ) : (
        <div className="rounded-xl border border-braise/50 bg-braise/15 p-3 text-xl font-bold text-braise">Excédent : {fcfa(diff)}</div>
      )
  }

  return (
    <Feuille titre={`Argent de ${s.nom}`} onFermer={onFermer}>
      <div className="mb-3 rounded-xl bg-black/25 p-3">
        <div className="text-lg text-white/65">{s.il} doit te remettre</div>
        <div className="chiffres text-[24px] font-bold text-braise">{fcfa(attendu)}</div>
      </div>

      <label htmlFor="somme-recue" className="mb-1 block text-lg font-semibold text-white/70">Somme comptée</label>
      <div className="flex items-center gap-2 rounded-xl border-2 border-white/15 bg-white/5 pr-4 focus-within:border-braise">
        <input
          id="somme-recue"
          inputMode="numeric"
          autoFocus
          value={montant ? nombre(montant) : ''}
          onChange={(e) => setTxt(e.target.value)}
          placeholder="0"
          className="h-12 min-w-0 flex-1 bg-transparent px-4 text-[22px] font-bold text-white placeholder:text-white/30 focus:outline-none"
        />
        <span className="text-lg font-bold text-white/60">FCFA</span>
      </div>

      <div className="mt-2 grid grid-cols-3 gap-2">
        <button onClick={() => setTxt(String(attendu))} className="btn-verre min-h-10 rounded-xl text-lg font-bold text-braise active:scale-95">Montant exact</button>
        <button onClick={() => setTxt(String(montant + 1000))} className="btn-verre min-h-10 rounded-xl text-lg font-bold active:scale-95">+1 000</button>
        <button onClick={() => setTxt(String(montant + 5000))} className="btn-verre min-h-10 rounded-xl text-lg font-bold active:scale-95">+5 000</button>
      </div>

      <div className="mt-3 min-h-[60px]">{resultat}</div>

      <Bouton
        variante="argent"
        brille={montant > 0}
        className={`mt-3 ${montant > 0 ? '' : '!bg-none !bg-white/10 !text-white/45 !shadow-none'}`}
        onClick={() => {
          if (montant <= 0) return dispatch({ type: 'TOAST', texte: 'Écris la somme comptée.', ton: 'erreur' })
          dispatch({ type: 'REMISE', id: s.id, montant, heure: heureMaintenant() })
          onFermer()
        }}
      >
        Valider
      </Bouton>
      <Bouton variante="fantome" className="mt-2" onClick={onFermer}>Annuler</Bouton>
    </Feuille>
  )
}
