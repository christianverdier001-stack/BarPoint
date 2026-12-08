import { useState } from 'react'
import { useStore } from '../store.jsx'
import { Feuille, Bouton } from './ui.jsx'
import Remise from './Remise.jsx'
import { fcfa, heureMaintenant } from '../utils'

// Le serveur part : on compte l'argent qu'il remet et on note l'écart.
export default function FinService({ serveurId, onFermer, allerA }) {
  const { calc, dispatch } = useStore()
  const s = calc.lignes.find((l) => l.id === serveurId)
  const [remise, setRemise] = useState(false)
  const argentOk = s.doit <= 0
  const clientsOk = s.aEncaisser === 0
  const tout = argentOk && clientsOk

  return (
    <Feuille titre={`Fin de service de ${s.nom}`} onFermer={onFermer}>
      <div className="flex flex-col gap-3">
        <div className="rounded-xl bg-black/25 p-3">
          <div className="text-lg text-white/65">Déjà encaissé avec les clients de {s.nom}</div>
          <div className="chiffres text-[19px] font-bold">{fcfa(s.vendu)}</div>
          <div className="text-base text-white/55">dont {fcfa(s.momo)} en Mobile Money (déjà chez toi)</div>
        </div>

        <div className={`rounded-xl border p-3 ${argentOk ? 'border-argent/30 bg-argent/10' : 'border-braise/40 bg-braise/10'}`}>
          <div className="text-lg font-semibold text-white/70">Argent (espèces)</div>
          {argentOk ? (
            <div className="text-xl font-bold text-argent">✓ {s.vendu === 0 ? 'Rien à remettre' : `Remis : ${fcfa(s.remis + s.direct)}`}</div>
          ) : (
            <>
              <div className="text-xl font-bold">{s.il} doit encore te remettre {fcfa(s.doit)}</div>
              <Bouton variante="neutre" className="mt-2 !border-braise/60 text-braise" onClick={() => setRemise(true)}>
                Compter son argent
              </Bouton>
            </>
          )}
        </div>

        <div className={`rounded-xl border p-3 ${clientsOk ? 'border-argent/30 bg-argent/10' : 'border-braise/40 bg-braise/10'}`}>
          <div className="text-lg font-semibold text-white/70">Clients qui n'ont pas encore payé</div>
          {clientsOk ? (
            <div className="text-xl font-bold text-argent">✓ Toutes ses commandes sont payées</div>
          ) : (
            <>
              <div className="text-xl font-bold">{s.nbOuvertes} commande{s.nbOuvertes > 1 ? 's' : ''} ouverte{s.nbOuvertes > 1 ? 's' : ''} : {fcfa(s.aEncaisser)}</div>
              {allerA && (
                <Bouton variante="neutre" className="mt-2 !border-braise/60 text-braise" onClick={() => { onFermer(); allerA('caisse', 'encaisser') }}>
                  Aller les encaisser
                </Bouton>
              )}
            </>
          )}
        </div>

        <div className={`rounded-xl p-3 ${tout ? 'bg-argent/10' : 'bg-alerte/15'}`}>
          {tout ? (
            <div className="text-xl font-bold text-argent">✓ Aucun écart</div>
          ) : (
            <>
              <div className="text-xl font-bold text-[#ff7b7b]">Écart si tu valides maintenant</div>
              {!argentOk && <div className="text-lg">Argent manquant : <b>{fcfa(s.doit)}</b></div>}
              {!clientsOk && <div className="text-lg">Clients partis sans payer : <b>{fcfa(s.aEncaisser)}</b></div>}
            </>
          )}
        </div>
      </div>

      <Bouton brille className="mt-4" onClick={() => { dispatch({ type: 'FIN_SERVICE', id: s.id, heure: heureMaintenant() }); onFermer() }}>
        {tout ? 'Valider la fin de service' : 'Valider avec écart'}
      </Bouton>
      <Bouton variante="fantome" className="mt-2" onClick={onFermer}>Pas encore</Bouton>

      {remise && <Remise serveurId={s.id} onFermer={() => setRemise(false)} />}
    </Feuille>
  )
}
