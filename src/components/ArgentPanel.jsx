import { useState } from 'react'
import Motif from './Motif.jsx'
import { useStore } from '../store.jsx'
import { Bouton } from './ui.jsx'
import Remise from './Remise.jsx'
import { fcfa, heureMaintenant } from '../utils'

function Ligne({ label, valeur, ton = '' }) {
  return (
    <div className="flex items-baseline justify-between gap-2 py-1.5">
      <span className="text-xl text-white/70">{label}</span>
      <span className={`chiffres text-xl font-bold ${ton}`}>{valeur}</span>
    </div>
  )
}

// L'argent de ce serveur : vendu, remis, reste à remettre
export default function ArgentPanel({ serveurId }) {
  const { calc, dispatch } = useStore()
  const [remise, setRemise] = useState(false)
  const [annuler, setAnnuler] = useState(false)
  const s = calc.lignes.find((l) => l.id === serveurId)
  const aPaye = s.doit <= 0

  return (
    <div>
      <div className="carte p-4">
        <Ligne label={`${s.nom} a vendu :`} valeur={fcfa(s.vendu)} />
        <Ligne label="En espèces :" valeur={fcfa(s.espece)} />
        <Ligne label="En MoMo (déjà chez toi) :" valeur={fcfa(s.momo)} />
        {s.direct > 0 && <Ligne label="Encaissé par toi (tiroir) :" valeur={fcfa(s.direct)} />}
        <Ligne label="Déjà remis :" valeur={fcfa(s.remis)} />
      </div>

      <div className={`mt-3 rounded-2xl border p-4 ${aPaye ? 'border-argent/30 bg-argent/12' : 'border-braise/30 bg-braise/12'}`}>
        <div className="text-xl font-semibold text-white/80">{s.doit < 0 ? 'Excédent remis :' : `${s.il} doit te remettre :`}</div>
        <div className={`chiffres text-[24px] font-bold leading-tight ${aPaye ? 'text-argent' : 'text-braise'}`}>{fcfa(Math.abs(s.doit))}</div>
      </div>

      {!s.fin && (
        <>
          {!aPaye ? (
            <Bouton variante="argent" brille className="mt-3" onClick={() => setRemise(true)}>A payé</Bouton>
          ) : (
            <div className="mt-3 flex min-h-11 items-center justify-center text-xl font-bold text-argent">
              {s.aEncaisser > 0 ? `${s.nom} : ses clients n'ont pas encore payé ${fcfa(s.aEncaisser)}` : s.vendu === 0 ? `${s.nom} n'a encore rien pris` : `✓ ${s.nom} a payé`}
            </div>
          )}
          {s.remises.length > 0 && (
            <Bouton variante="fantome" className="mt-2" onClick={() => setAnnuler(true)}>Annuler la dernière remise</Bouton>
          )}
        </>
      )}

      <h3 className="mb-2 mt-5 text-xl font-bold">Remises reçues</h3>
      {s.remises.length === 0 && s.remisesAnnulees.length === 0 ? (
        <p className="text-lg text-white/55">Aucune remise pour le moment.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {s.remises.map((r, i) => (
            <li key={r.id || i} className="carte flex items-center gap-3 !rounded-xl !p-3 text-lg">
              <span className="chiffres text-white/55">{r.heure}</span>
              <span className="flex-1">Remise</span>
              <b className="chiffres text-argent">{fcfa(r.montant)}</b>
            </li>
          ))}
          {s.remisesAnnulees.map((r, i) => (
            <li key={r.id || `a${i}`} className="carte flex items-center gap-3 !rounded-xl !p-3 text-lg opacity-55">
              <span className="chiffres text-white/55">{r.heure}</span>
              <span className="min-w-0 flex-1"><span className="line-through">Remise</span><span className="block text-base">annulée à {r.annulee.heure} : {r.annulee.motif}</span></span>
              <b className="chiffres text-white/40 line-through">{fcfa(r.montant)}</b>
            </li>
          ))}
        </ul>
      )}
      {annuler && (
        <Motif
          titre="Annuler la dernière remise ?"
          intro={<p className="text-lg text-white/70">La remise reste écrite, barrée, avec la raison. {s.nom} te devra de nouveau cette somme.</p>}
          choix={['Erreur de saisie', 'Mauvais serveur', 'Doublon']}
          bouton="Oui, annuler la remise"
          onConfirmer={(motif) => { dispatch({ type: 'ANNULER_REMISE', id: s.id, motif, heure: heureMaintenant() }); setAnnuler(false) }}
          onFermer={() => setAnnuler(false)}
        />
      )}
      {remise && <Remise serveurId={s.id} onFermer={() => setRemise(false)} />}
    </div>
  )
}
