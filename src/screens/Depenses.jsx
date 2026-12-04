import { useState } from 'react'
import Motif from '../components/Motif.jsx'
import { useStore } from '../store.jsx'
import { TYPES_DEPENSE } from '../data'
import { Carte, Bouton, Fleche } from '../components/ui.jsx'
import { fcfa, nombre, heureMaintenant } from '../utils'

export default function Depenses({ allerA, retour }) {
  const { etat, calc, dispatch } = useStore()
  const [type, setType] = useState(null)
  const [retirer, setRetirer] = useState(null)
  const [nomAutre, setNomAutre] = useState('')
  const [montant, setMontant] = useState('')
  const [caisse, setCaisse] = useState(true) // payée avec l'argent du tiroir

  const valeur = parseInt(montant.replace(/\D/g, ''), 10) || 0
  const label = type === 'autre' ? nomAutre.trim() || 'Autre' : TYPES_DEPENSE.find((t) => t.id === type)?.nom
  const pret = type && valeur > 0

  const ajouter = () => {
    if (!type) return dispatch({ type: 'TOAST', texte: 'Choisis d\'abord : Glace, Poisson, Gaz...', ton: 'erreur' })
    if (valeur <= 0) return dispatch({ type: 'TOAST', texte: 'Écris le montant.', ton: 'erreur' })
    dispatch({ type: 'AJOUTER_DEPENSE', label, montant: valeur, caisse, heure: heureMaintenant() })
    setType(null)
    setNomAutre('')
    setMontant('')
  }

  return (
    <div className="flex-1 overflow-y-auto px-4 pb-6 pt-1 sans-barre col-etroite">
      <button
        onClick={() => allerA(retour || 'point')}
        className="mb-2 flex min-h-11 items-center gap-2 rounded-2xl pr-4 text-xl font-bold text-braise active:scale-95"
      >
        <span className="text-3xl">‹</span> {retour === 'menu' ? 'Menu' : retour === 'accueil' ? 'Accueil' : 'Retour au Point du Soir'}
      </button>
      <h1 className="entre-doux text-[26px] font-bold leading-tight tracking-tight">Dépenses du jour</h1>
      <div className="mb-4 mt-1 text-xl text-white/70">
        Total : <span className="chiffres font-bold text-[#ff7b7b]">{fcfa(calc.totalDepenses)}</span>
      </div>

      <button onClick={() => allerA('charges')} className="carte cliquable group mb-4 flex w-full items-center gap-3 !p-3 text-left">
        <span aria-hidden="true" className="text-3xl">🧾</span>
        <span className="min-w-0 flex-1"><span className="block text-lg font-bold">Loyer, électricité, eau, internet ?</span><span className="block text-base text-white/60">Ces charges se paient chaque mois : elles sont dans Charges du mois.</span></span>
        <Fleche />
      </button>

      <div className="grid grid-cols-2 gap-3">
        {TYPES_DEPENSE.map((t, i) => (
          <button
            key={t.id}
            onClick={() => setType(t.id)}
            aria-pressed={type === t.id}
            className={`flex min-h-11 items-center justify-center gap-2 rounded-2xl border-2 text-2xl font-bold transition active:scale-95 ${
              i === 4 ? 'col-span-2' : ''
            } ${type === t.id ? 'border-braise bg-braise/20 shadow-[0_0_28px_-8px_rgba(255,122,0,0.8)]' : 'border-white/10 bg-white/5'}`}
          >
            <span className="text-3xl">{t.emoji}</span>
            {t.nom}
          </button>
        ))}
      </div>

      <label htmlFor="nom-depense" className="mb-1 mt-3 block text-lg font-semibold text-white/70">Ta dépense n'est pas dans la liste ? Écris-la ici</label>
      <input
        id="nom-depense"
        value={nomAutre}
        maxLength={40}
        onChange={(e) => { setNomAutre(e.target.value); if (e.target.value.trim()) setType('autre') }}
        onFocus={() => setType('autre')}
        placeholder="Ex : Réparation frigo, Transport, Sachets"
        autoComplete="off"
        className="h-11 w-full rounded-2xl border-2 border-white/15 bg-white/5 px-4 text-xl font-bold text-white placeholder:text-white/40 focus:border-braise"
      />

      <div className="mt-3 flex items-center gap-2 rounded-2xl border-2 border-white/15 bg-white/5 pr-4 focus-within:border-braise">
        <input
          id="montant-depense"
          inputMode="numeric"
          value={valeur ? nombre(valeur) : ''}
          onChange={(e) => setMontant(e.target.value)}
          placeholder="Montant"
          className="h-11 min-w-0 flex-1 bg-transparent px-4 text-3xl font-bold text-white placeholder:text-white/30 focus:outline-none"
        />
        <span className="text-xl font-bold text-white/70">FCFA</span>
      </div>

      <div className="mt-2 grid grid-cols-3 gap-2">
        {[1000, 5000, 10000].map((n) => (
          <button
            key={n}
            onClick={() => setMontant(String(valeur + n))}
            className="btn-verre min-h-11 rounded-2xl text-xl font-bold active:scale-95"
          >
            +{nombre(n)}
          </button>
        ))}
      </div>

      <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3">
        <div className="min-w-0">
          <div className="text-xl font-bold">Payé avec l'argent du tiroir</div>
          <div className="text-base text-white/55">{caisse ? "L'argent sort de la caisse du gérant." : "Payé de ta poche : la caisse ne bouge pas."}</div>
        </div>
        <button type="button" role="switch" aria-checked={caisse} aria-label="Payé avec l'argent du tiroir" onClick={() => setCaisse(!caisse)} className={`relative h-8 w-14 shrink-0 rounded-full transition ${caisse ? 'bg-argent' : 'bg-white/15'}`}>
          <span className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all ${caisse ? 'left-7' : 'left-1'}`} />
        </button>
      </div>

      <Bouton
        brille={pret}
        className={`mt-4 min-h-[48px] text-2xl ${pret ? '' : '!bg-none !bg-white/10 !text-white/45 !shadow-none'}`}
        onClick={ajouter}
      >
        Ajouter dépense
      </Bouton>

      <h2 className="mb-2 mt-6 text-2xl font-bold tracking-tight">Déjà notées aujourd'hui</h2>
      {calc.depenses.length === 0 && calc.depensesAnnulees.length === 0 ? (
        <p className="text-xl text-white/60">Aucune dépense pour le moment.</p>
      ) : (
        <div className="flex flex-col gap-2">
          {calc.depensesAnnulees.map((d) => (
            <Carte key={d.id} className="flex items-center gap-3 !p-3 opacity-55">
              <div className="min-w-0 flex-1">
                <div className="truncate text-xl font-bold line-through">{d.label}</div>
                <div className="chiffres text-xl font-bold text-white/45 line-through">{fcfa(d.montant)}</div>
                <div className="text-base text-white/55">Annulée à {d.annulee.heure} : {d.annulee.motif}</div>
              </div>
            </Carte>
          ))}
          {calc.depenses.map((d) => (
            <Carte key={d.id} className="flex items-center gap-3 !p-3">
              <div className="min-w-0 flex-1">
                <div className="truncate text-xl font-bold">{d.label}</div>
                <div className="chiffres text-2xl font-bold text-[#ff7b7b]">{fcfa(d.montant)}</div>
                <div className="text-base text-white/50">{d.caisse === false ? 'Payé de ta poche' : 'Payé avec la caisse'}{d.heure ? ` · ${d.heure}` : ''}</div>
              </div>
              <button
                aria-label={`Enlever la dépense ${d.label}`}
                onClick={() => setRetirer(d)}
                className="h-11 w-11 shrink-0 rounded-2xl btn-verre text-2xl font-bold text-[#ff7b7b] active:scale-90"
              >
                ✕
              </button>
            </Carte>
          ))}
        </div>
      )}
      {retirer && (
        <Motif
          titre="Annuler cette dépense ?"
          intro={<p className="text-lg text-white/70">« {retirer.label} » ({fcfa(retirer.montant)}) reste écrite dans la liste, barrée, avec la raison. Elle ne compte plus dans le bénéfice ni dans le tiroir.</p>}
          choix={['Erreur de saisie', 'Doublon', 'Mauvais montant']}
          bouton="Oui, annuler la dépense"
          onConfirmer={(motif) => { dispatch({ type: 'SUPPRIMER_DEPENSE', id: retirer.id, motif, heure: heureMaintenant() }); setRetirer(null) }}
          onFermer={() => setRetirer(null)}
        />
      )}
    </div>
  )
}
