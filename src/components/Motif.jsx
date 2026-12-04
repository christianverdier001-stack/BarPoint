import { useState } from 'react'
import { Feuille, Bouton } from './ui.jsx'

// « Pourquoi ? » : annuler, enlever ou corriger quelque chose demande toujours un motif.
// Le motif est gardé avec la date et l'heure : l'opération annulée reste lisible, jamais effacée.
const CHOIX = ['Erreur de saisie', 'Client parti sans payer', 'Doublon', 'Client remboursé']

export default function Motif({ titre, intro, choix = CHOIX, bouton = 'Confirmer', ton = 'alerte', onConfirmer, onFermer }) {
  const [motif, setMotif] = useState('')
  const pret = motif.trim().length >= 2
  return (
    <Feuille titre={titre} onFermer={onFermer}>
      {intro}
      <div className="mt-3 text-lg font-semibold text-white/80">Pourquoi ?</div>
      <div className="mt-2 flex flex-wrap gap-2">
        {choix.map((c) => (
          <button key={c} type="button" onClick={() => setMotif(c)} aria-pressed={motif === c} className={`min-h-10 rounded-full border px-3 text-lg font-semibold ${motif === c ? 'border-braise bg-braise/15 text-braise' : 'border-white/10 bg-white/5 text-white/75'}`}>{c}</button>
        ))}
      </div>
      <input
        aria-label="Motif"
        value={motif}
        maxLength={120}
        onChange={(e) => setMotif(e.target.value)}
        placeholder="Ou écris la raison"
        className="mt-3 h-12 w-full rounded-xl border-2 border-white/15 bg-white/5 px-3 text-xl text-white placeholder:text-white/35"
      />
      <Bouton variante={ton} className="mt-4" disabled={!pret} style={pret ? undefined : { opacity: 0.45 }} onClick={() => { if (pret) onConfirmer(motif.trim()) }}>{bouton}</Bouton>
      <Bouton variante="fantome" className="mt-2" onClick={onFermer}>Non, laisser tel quel</Bouton>
    </Feuille>
  )
}
